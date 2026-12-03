// Server-only Polar (merchant of record) client using plain fetch.
// POLAR_ACCESS_TOKEN: organization access token. POLAR_SERVER: 'production' for real payments, anything else = sandbox.
// Polar is the source of truth: webhooks only tell us *which* company to re-check; we then ask Polar directly.
import { createHmac, timingSafeEqual } from 'crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import { PAID_PLANS, pickSubscription, type ActiveSub, type PlanId } from './plans';

export type PolarResult<T> = { ok: true; data: T } | { ok: false; status: number; message: string };

export function polarMode(): 'production' | 'sandbox' {
  return process.env.POLAR_SERVER === 'production' ? 'production' : 'sandbox';
}
export function polarConfigured(): boolean {
  return Boolean(process.env.POLAR_ACCESS_TOKEN);
}
function base(): string {
  return polarMode() === 'production' ? 'https://api.polar.sh/v1' : 'https://sandbox-api.polar.sh/v1';
}

async function polar<T>(method: string, path: string, body?: unknown): Promise<PolarResult<T>> {
  const token = process.env.POLAR_ACCESS_TOKEN;
  if (!token) return { ok: false, status: 0, message: 'POLAR_ACCESS_TOKEN not set' };
  try {
    const res = await fetch(base() + path, {
      method,
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', Accept: 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: 'no-store',
    });
    const text = await res.text();
    let json: unknown = null;
    try {
      json = text ? JSON.parse(text) : null;
    } catch {
      json = null;
    }
    if (res.ok) return { ok: true, data: (json ?? {}) as T };
    const detail = (json as { detail?: unknown } | null)?.detail;
    const message = (typeof detail === 'string' ? detail : JSON.stringify(detail ?? text)).slice(0, 300);
    return { ok: false, status: res.status, message };
  } catch (err) {
    return { ok: false, status: 0, message: err instanceof Error ? err.message : String(err) };
  }
}

type Product = { id: string; name: string; is_archived?: boolean; metadata?: Record<string, unknown> };
type Page<T> = { items?: T[]; pagination?: { max_page?: number } };

async function listProducts(): Promise<PolarResult<Product[]>> {
  const all: Product[] = [];
  for (let page = 1; page <= 10; page++) {
    const r = await polar<Page<Product>>('GET', `/products/?limit=100&page=${page}`);
    if (!r.ok) return r;
    all.push(...(r.data.items ?? []));
    if (page >= (r.data.pagination?.max_page ?? 1)) break;
  }
  return { ok: true, data: all };
}

const PLAN_KEY = 'rampup_plan';

/** productId -> plan, for every Rampup product (archived ones too, so old subscriptions still count). */
export async function productPlanMap(): Promise<PolarResult<Record<string, PlanId>>> {
  const r = await listProducts();
  if (!r.ok) return r;
  const map: Record<string, PlanId> = {};
  for (const p of r.data) {
    const plan = p.metadata?.[PLAN_KEY];
    if (typeof plan === 'string' && PAID_PLANS.some((x) => x.id === plan)) map[p.id] = plan as PlanId;
  }
  return { ok: true, data: map };
}

/** Finds Rampup's products in Polar, creating any that are missing. Returns plan -> productId. */
export async function ensureProducts(): Promise<PolarResult<Record<string, string>>> {
  const r = await listProducts();
  if (!r.ok) return r;
  const byPlan: Record<string, string> = {};
  // Oldest first, so if two were ever created at once we keep using the same one.
  for (const p of [...r.data].reverse()) {
    const plan = p.metadata?.[PLAN_KEY];
    if (typeof plan === 'string' && !p.is_archived && !byPlan[plan]) byPlan[plan] = p.id;
  }
  for (const plan of PAID_PLANS) {
    if (byPlan[plan.id]) continue;
    const c = await polar<Product>('POST', '/products/', {
      name: `Rampup ${plan.name}`,
      description: plan.blurb,
      recurring_interval: 'month',
      prices: [{ amount_type: 'fixed', price_amount: plan.priceCents, price_currency: 'usd' }],
      metadata: { [PLAN_KEY]: plan.id },
    });
    if (!c.ok) return c;
    byPlan[plan.id] = c.data.id;
  }
  return { ok: true, data: byPlan };
}

export async function createCheckout(input: {
  productId: string;
  companyId: string;
  email?: string | null;
  successUrl: string;
  returnUrl: string;
}): Promise<PolarResult<{ url: string }>> {
  const r = await polar<{ url?: string }>('POST', '/checkouts/', {
    products: [input.productId],
    external_customer_id: input.companyId,
    ...(input.email ? { customer_email: input.email } : {}),
    success_url: input.successUrl,
    return_url: input.returnUrl,
    metadata: { company_id: input.companyId },
  });
  if (!r.ok) return r;
  if (!r.data.url) return { ok: false, status: 0, message: 'checkout has no url' };
  return { ok: true, data: { url: r.data.url } };
}

export async function createPortal(companyId: string, returnUrl: string): Promise<PolarResult<{ url: string }>> {
  const r = await polar<{ customer_portal_url?: string }>('POST', '/customer-sessions/', {
    external_customer_id: companyId,
    return_url: returnUrl,
  });
  if (!r.ok) return r;
  if (!r.data.customer_portal_url) return { ok: false, status: 0, message: 'no portal url' };
  return { ok: true, data: { url: r.data.customer_portal_url } };
}

type CustomerState = { id: string; external_id?: string | null; active_subscriptions?: ActiveSub[] };

/** null = Polar has no customer for this company yet. */
export async function getCustomerState(companyId: string): Promise<PolarResult<CustomerState | null>> {
  const r = await polar<CustomerState>('GET', `/customers/external/${encodeURIComponent(companyId)}/state`);
  if (!r.ok && r.status === 404) return { ok: true, data: null };
  return r;
}

/** Asks Polar for the company's current subscription and saves it. Safe to call any time. */
export async function syncCompanyBilling(admin: SupabaseClient, companyId: string): Promise<PolarResult<PlanId>> {
  const [state, map] = await Promise.all([getCustomerState(companyId), productPlanMap()]);
  if (!state.ok) return state;
  if (!map.ok) return map;
  const { plan, sub } = pickSubscription(state.data?.active_subscriptions ?? [], map.data);
  const { error } = await admin.from('company_billing').upsert({
    company_id: companyId,
    plan,
    status: sub?.status ?? 'none',
    polar_customer_id: state.data?.id ?? null,
    polar_subscription_id: sub?.id ?? null,
    current_period_end: sub?.current_period_end ?? null,
    cancel_at_period_end: Boolean(sub?.cancel_at_period_end),
    synced_at: new Date().toISOString(),
  });
  if (error) return { ok: false, status: 0, message: error.message };
  return { ok: true, data: plan };
}

const WEBHOOK_EVENTS = [
  'customer.state_changed',
  'subscription.created',
  'subscription.updated',
  'subscription.active',
  'subscription.canceled',
  'subscription.uncanceled',
  'subscription.revoked',
  'subscription.past_due',
];

function secretKey(): string {
  return `polar_webhook_secret_${polarMode()}`;
}

export async function getWebhookSecret(admin: SupabaseClient): Promise<string | null> {
  const { data } = await admin.from('billing_config').select('value').eq('key', secretKey()).maybeSingle();
  return (data?.value as string | undefined) ?? null;
}

/** Makes sure Polar notifies Rampup about subscription changes, and remembers the signing secret. */
export async function ensureWebhook(admin: SupabaseClient, url: string): Promise<PolarResult<'exists' | 'created'>> {
  type Endpoint = { id: string; url: string; secret?: string };
  const list = await polar<Page<Endpoint>>('GET', '/webhooks/endpoints?limit=100');
  if (!list.ok) return list;
  const existing = (list.data.items ?? []).find((e) => e.url === url);
  const stored = await getWebhookSecret(admin);
  if (existing) {
    if (!stored && existing.secret) {
      await admin.from('billing_config').upsert({ key: secretKey(), value: existing.secret, updated_at: new Date().toISOString() });
    }
    return { ok: true, data: 'exists' };
  }
  const created = await polar<Endpoint>('POST', '/webhooks/endpoints', { url, format: 'raw', events: WEBHOOK_EVENTS, name: 'Rampup' });
  if (!created.ok) return created;
  if (created.data.secret) {
    await admin.from('billing_config').upsert({ key: secretKey(), value: created.data.secret, updated_at: new Date().toISOString() });
  }
  return { ok: true, data: 'created' };
}

/**
 * Checks a Polar webhook signature (Standard Webhooks: v1,base64(HMAC-SHA256("id.timestamp.body"))).
 * Accepts both of Polar's key formats: the whsec_ secret's base64 part, or the raw secret's UTF-8 bytes.
 */
export function verifyWebhookSignature(
  secret: string,
  h: { id: string | null; timestamp: string | null; signature: string | null },
  body: string,
  nowSeconds = Math.floor(Date.now() / 1000),
): boolean {
  if (!h.id || !h.timestamp || !h.signature) return false;
  const ts = Number(h.timestamp);
  if (!Number.isFinite(ts) || Math.abs(nowSeconds - ts) > 300) return false;
  const signed = `${h.id}.${h.timestamp}.${body}`;
  const keys: Buffer[] = [Buffer.from(secret, 'utf8')];
  if (secret.startsWith('whsec_')) keys.push(Buffer.from(secret.slice(6), 'base64'));
  const expected = keys.map((k) => createHmac('sha256', k).update(signed).digest());
  const given = h.signature
    .split(' ')
    .map((part) => part.split(','))
    .filter(([v, s]) => v === 'v1' && s)
    .map(([, s]) => Buffer.from(s, 'base64'));
  return given.some((g) => expected.some((e) => e.length === g.length && timingSafeEqual(e, g)));
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Finds which company a webhook is about (we use the company id as Polar's external customer id). */
export function companyIdFromEvent(event: unknown): string | null {
  const d = (event as { data?: Record<string, unknown> } | null)?.data;
  if (!d || typeof d !== 'object') return null;
  const customer = d.customer as Record<string, unknown> | undefined;
  const metadata = d.metadata as Record<string, unknown> | undefined;
  const candidates = [d.external_id, customer?.external_id, d.external_customer_id, d.customer_external_id, metadata?.company_id];
  for (const c of candidates) if (typeof c === 'string' && UUID.test(c)) return c.toLowerCase();
  return null;
}
