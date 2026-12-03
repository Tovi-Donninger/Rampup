import { describe, expect, it } from 'vitest';
import {
  domainStatusLabel,
  formatFrom,
  itInstructions,
  normalizeDomain,
  normalizeRecords,
  parseAddress,
  senderFor,
  validateLocalPart,
  validateReplyTo,
  validateSenderName,
} from './email-settings';
import { classifyResendError } from './resend-domains';

const ok = (r: { ok: boolean; value?: string }) => (r.ok ? r.value : 'ERR');

describe('normalizeDomain', () => {
  it('accepts the ways people type a domain', () => {
    expect(ok(normalizeDomain('acme.com'))).toBe('acme.com');
    expect(ok(normalizeDomain('  ACME.com  '))).toBe('acme.com');
    expect(ok(normalizeDomain('https://www.acme.com/about?x=1'))).toBe('acme.com');
    expect(ok(normalizeDomain('hr@acme.co.il'))).toBe('acme.co.il');
    expect(ok(normalizeDomain('@acme.com'))).toBe('acme.com');
    expect(ok(normalizeDomain('mail.acme.com.'))).toBe('mail.acme.com');
    expect(ok(normalizeDomain('xn--4dbrk0ce.com'))).toBe('xn--4dbrk0ce.com');
  });

  it('rejects things that are not a domain', () => {
    for (const bad of ['', 'acme', 'acme.', '-acme.com', 'acme-.com', 'ac me.com', 'acme.c', '1.2.3.4', 'acme..com', 'a'.repeat(64) + '.com']) {
      expect(normalizeDomain(bad).ok, bad).toBe(false);
    }
  });

  it('rejects shared email services and hosting domains', () => {
    for (const bad of ['gmail.com', 'outlook.com', 'walla.co.il', 'rampup-donninger.vercel.app', 'x.resend.dev']) {
      const r = normalizeDomain(bad);
      expect(r.ok, bad).toBe(false);
      if (!r.ok) expect(r.error).toContain("can't be connected");
    }
  });
});

describe('field checks', () => {
  it('validates the from-address local part', () => {
    expect(ok(validateLocalPart('Onboarding'))).toBe('onboarding');
    expect(ok(validateLocalPart('people-team@acme.com'))).toBe('people-team');
    expect(ok(validateLocalPart('hr.team_1'))).toBe('hr.team_1');
    for (const bad of ['', '.hr', 'hr.', 'h..r', 'h r', 'hr+x', 'a'.repeat(65)]) expect(validateLocalPart(bad).ok, bad).toBe(false);
  });

  it('validates the sender name (empty = company name)', () => {
    expect(ok(validateSenderName('  '))).toBe('');
    expect(ok(validateSenderName('  Acme   People  '))).toBe('Acme People');
    expect(validateSenderName('a'.repeat(61)).ok).toBe(false);
    expect(validateSenderName('Evil <x@y.com>').ok).toBe(false);
    expect(validateSenderName('Say "hi"').ok).toBe(false);
  });

  it('validates the reply-to address (empty allowed)', () => {
    expect(ok(validateReplyTo(''))).toBe('');
    expect(ok(validateReplyTo(' HR@Acme.com '))).toBe('hr@acme.com');
    expect(validateReplyTo('not-an-email').ok).toBe(false);
  });
});

describe('sender', () => {
  const RAMPUP = 'Rampup <onboarding@resend.dev>';

  it('parses and formats addresses', () => {
    expect(parseAddress(RAMPUP)).toEqual({ name: 'Rampup', email: 'onboarding@resend.dev' });
    expect(parseAddress('"A, B" <a@b.com>')).toEqual({ name: 'A, B', email: 'a@b.com' });
    expect(parseAddress('a@b.com')).toEqual({ name: '', email: 'a@b.com' });
    expect(formatFrom('Acme', 'a@b.com')).toBe('"Acme" <a@b.com>');
    expect(formatFrom('Bad "name" <x>\r\nBcc: y', 'a@b.com')).toBe('"Bad name x Bcc: y" <a@b.com>');
  });

  it('sends via Rampup until a domain is verified', () => {
    expect(senderFor({ companyName: 'Acme' }, RAMPUP)).toEqual({ from: '"Acme via Rampup" <onboarding@resend.dev>', replyTo: undefined });
    expect(senderFor({ companyName: 'Acme', senderName: 'Acme People', replyTo: 'hr@acme.com' }, RAMPUP)).toEqual({
      from: '"Acme People via Rampup" <onboarding@resend.dev>',
      replyTo: 'hr@acme.com',
    });
  });

  it('sends from the verified domain with Rampup as fallback', () => {
    expect(senderFor({ companyName: 'Acme', fromEmail: 'onboarding@acme.com' }, RAMPUP)).toEqual({
      from: '"Acme" <onboarding@acme.com>',
      replyTo: undefined,
      fallbackFrom: '"Acme via Rampup" <onboarding@resend.dev>',
    });
  });

  it('cleans a company name that contains header characters', () => {
    expect(senderFor({ companyName: 'A<b>\n"c"' }, RAMPUP).from).toBe('"Ab c via Rampup" <onboarding@resend.dev>');
  });
});

describe('domain records and status', () => {
  it('keeps only the record fields we show', () => {
    expect(
      normalizeRecords([
        { record: 'SPF', name: 'send', type: 'MX', ttl: 'Auto', status: 'not_started', value: 'feedback-smtp.us-east-1.amazonses.com', priority: 10 },
        { record: 'DKIM', name: 'resend._domainkey', type: 'TXT', value: 'p=MIGf', status: 'verified' },
        { type: '', value: '' },
        null,
      ]),
    ).toEqual([
      { type: 'MX', name: 'send', value: 'feedback-smtp.us-east-1.amazonses.com', priority: 10, status: 'not_started' },
      { type: 'TXT', name: 'resend._domainkey', value: 'p=MIGf', priority: null, status: 'verified' },
    ]);
    expect(normalizeRecords('nope')).toEqual([]);
  });

  it('labels every status', () => {
    expect(domainStatusLabel('verified').tone).toBe('ok');
    expect(domainStatusLabel('failed').tone).toBe('bad');
    expect(domainStatusLabel('pending').tone).toBe('wait');
    expect(domainStatusLabel('not_started').label).toBe('Waiting for the DNS records');
    expect(domainStatusLabel('something_new').tone).toBe('wait');
  });

  it('writes IT instructions with every record', () => {
    const text = itInstructions(
      'acme.com',
      [
        { type: 'MX', name: 'send', value: 'mx.example', priority: 10, status: '' },
        { type: 'TXT', name: 'resend._domainkey', value: 'p=KEY', priority: null, status: '' },
      ],
      'Acme',
    );
    expect(text).toContain('1. Type: MX');
    expect(text).toContain('Priority: 10');
    expect(text).toContain('2. Type: TXT');
    expect(text).toContain('Value: p=KEY');
    expect(text).toContain('acme.com');
  });

  it('classifies Resend errors', () => {
    expect(classifyResendError(401, 'restricted_api_key', 'This API key is restricted to only send emails')).toBe('not_enabled');
    expect(classifyResendError(403, 'validation_error', 'The acme.com domain has been registered already')).toBe('exists');
    expect(classifyResendError(404, 'not_found', 'Domain not found')).toBe('not_found');
    expect(classifyResendError(422, 'validation_error', 'Invalid domain')).toBe('invalid');
    expect(classifyResendError(500, 'internal_server_error', 'oops')).toBe('error');
  });
});
