import { createHmac } from 'crypto';
import { describe, expect, it } from 'vitest';
import { PLANS, formatPrice, getPlan, isPaidPlanId, pickSubscription, planFeatures } from './plans';
import { companyIdFromEvent, verifyWebhookSignature } from './polar';

describe('plans', () => {
  it('matches the database limits (private.plan_active_limit / plan_allows_custom_domain)', () => {
    expect(PLANS.map((p) => [p.id, p.activeLimit, p.customDomain])).toEqual([
      ['free', 2, false],
      ['starter', 10, false],
      ['team', 40, true],
      ['business', null, true],
    ]);
  });

  it('formats prices and features', () => {
    expect(formatPrice(0)).toBe('Free');
    expect(formatPrice(1900)).toBe('$19/month');
    expect(formatPrice(1950)).toBe('$19.50/month');
    expect(planFeatures(getPlan('business'))[0]).toBe('Unlimited active onboardings');
    expect(planFeatures(getPlan('free'))[0]).toBe('Up to 2 active onboardings at a time');
  });

  it('falls back to Free for unknown plans and only accepts paid plan ids for checkout', () => {
    expect(getPlan('nope').id).toBe('free');
    expect(getPlan(null).id).toBe('free');
    expect(isPaidPlanId('team')).toBe(true);
    expect(isPaidPlanId('free')).toBe(false);
    expect(isPaidPlanId('admin')).toBe(false);
  });

  it('picks the plan from Polar subscriptions', () => {
    const map = { p_starter: 'starter', p_team: 'team', p_business: 'business' } as const;
    expect(pickSubscription([], map)).toEqual({ plan: 'free', sub: null });
    expect(pickSubscription([{ id: 's1', status: 'active', product_id: 'p_team' }], map).plan).toBe('team');
    expect(pickSubscription([{ id: 's1', status: 'trialing', product_id: 'p_starter' }], map).plan).toBe('starter');
    // unknown product (not a Rampup plan) is ignored
    expect(pickSubscription([{ id: 's1', status: 'active', product_id: 'other' }], map).plan).toBe('free');
    // ended subscriptions don't count
    expect(pickSubscription([{ id: 's1', status: 'canceled', product_id: 'p_team' }], map).plan).toBe('free');
    // if there are two, the bigger plan wins
    const two = pickSubscription(
      [
        { id: 's1', status: 'active', product_id: 'p_starter' },
        { id: 's2', status: 'active', product_id: 'p_business' },
      ],
      map,
    );
    expect(two.plan).toBe('business');
    expect(two.sub?.id).toBe('s2');
  });
});

describe('Polar webhook signature', () => {
  const body = '{"type":"customer.state_changed","data":{}}';
  const id = 'msg_123';
  const now = 1_800_000_000;
  const sign = (key: Buffer, ts = now) => `v1,${createHmac('sha256', key).update(`${id}.${ts}.${body}`).digest('base64')}`;
  const rawKey = Buffer.from('c2VjcmV0LWtleS1ieXRlcw==', 'base64');
  const secret = `whsec_${rawKey.toString('base64')}`;

  it('accepts a Standard Webhooks signature (base64 part of whsec_)', () => {
    expect(verifyWebhookSignature(secret, { id, timestamp: String(now), signature: sign(rawKey) }, body, now)).toBe(true);
  });

  it("accepts Polar's older format (UTF-8 bytes of the whole secret)", () => {
    const sig = sign(Buffer.from(secret, 'utf8'));
    expect(verifyWebhookSignature(secret, { id, timestamp: String(now), signature: `v1,bogus ${sig}` }, body, now)).toBe(true);
  });

  it('rejects wrong signatures, changed bodies, old timestamps and missing headers', () => {
    const good = sign(rawKey);
    expect(verifyWebhookSignature(secret, { id, timestamp: String(now), signature: 'v1,AAAA' }, body, now)).toBe(false);
    expect(verifyWebhookSignature(secret, { id, timestamp: String(now), signature: good }, body + ' ', now)).toBe(false);
    expect(verifyWebhookSignature('whsec_b3RoZXI=', { id, timestamp: String(now), signature: good }, body, now)).toBe(false);
    expect(verifyWebhookSignature(secret, { id, timestamp: String(now - 600), signature: sign(rawKey, now - 600) }, body, now)).toBe(false);
    expect(verifyWebhookSignature(secret, { id: null, timestamp: String(now), signature: good }, body, now)).toBe(false);
    expect(verifyWebhookSignature(secret, { id, timestamp: 'abc', signature: good }, body, now)).toBe(false);
  });
});

describe('companyIdFromEvent', () => {
  const cid = '349ce039-1814-4053-a1bb-c15fe09d4f0f';
  it('finds the company in every place Polar may put it', () => {
    expect(companyIdFromEvent({ type: 'customer.state_changed', data: { external_id: cid } })).toBe(cid);
    expect(companyIdFromEvent({ type: 'subscription.active', data: { customer: { external_id: cid.toUpperCase() } } })).toBe(cid);
    expect(companyIdFromEvent({ type: 'subscription.updated', data: { metadata: { company_id: cid } } })).toBe(cid);
  });
  it('ignores events without a valid company id', () => {
    expect(companyIdFromEvent({ type: 'x', data: { external_id: 'not-a-uuid' } })).toBeNull();
    expect(companyIdFromEvent({ type: 'x' })).toBeNull();
    expect(companyIdFromEvent(null)).toBeNull();
    expect(companyIdFromEvent('nope')).toBeNull();
  });
});
