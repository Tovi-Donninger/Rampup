import { validateEmail, type Check } from './validation';

// Same rule as the database check on company_email_domains.domain.
const DOMAIN_RE = /^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]{0,61}[a-z0-9]$/;
const LOCAL_RE = /^[a-z0-9]([a-z0-9._-]{0,62}[a-z0-9])?$/;

// Shared email services and hosting domains: nobody can prove they own these, so they can't be connected.
const PUBLIC_DOMAINS = [
  'gmail.com', 'googlemail.com', 'outlook.com', 'hotmail.com', 'live.com', 'msn.com', 'yahoo.com', 'ymail.com',
  'icloud.com', 'me.com', 'mac.com', 'aol.com', 'proton.me', 'protonmail.com', 'pm.me', 'gmx.com', 'gmx.net',
  'mail.com', 'zoho.com', 'yandex.com', 'yandex.ru', 'walla.co.il', 'walla.com', 'bezeqint.net', 'netvision.net.il',
  'resend.dev', 'vercel.app', 'supabase.co', 'github.io', 'netlify.app', 'pages.dev', 'herokuapp.com',
];

export function isPublicDomain(domain: string): boolean {
  return PUBLIC_DOMAINS.some((p) => domain === p || domain.endsWith(`.${p}`));
}

/** Accepts "acme.com", "https://www.acme.com/about" or "hr@acme.com" and returns "acme.com". */
export function normalizeDomain(input: string): Check {
  let v = input.trim().toLowerCase();
  v = v.replace(/^[a-z][a-z0-9+.-]*:\/\//, '');
  v = v.split(/[/?#\s]/)[0];
  if (v.includes('@')) v = v.slice(v.lastIndexOf('@') + 1);
  v = v.replace(/\.$/, '');
  if (v.startsWith('www.')) v = v.slice(4);
  if (!v) return { ok: false, error: "Enter your company's domain, for example acme.com." };
  if (v.length > 253 || !DOMAIN_RE.test(v)) {
    return { ok: false, error: "That doesn't look like a domain. Enter it like acme.com (without https:// or www)." };
  }
  if (isPublicDomain(v)) {
    return { ok: false, error: `${v} is a shared email service, so it can't be connected. Use a domain your company owns.` };
  }
  return { ok: true, value: v };
}

/** The part before the @ in the sender address, e.g. "onboarding" in onboarding@acme.com. */
export function validateLocalPart(input: string): Check {
  let v = input.trim().toLowerCase();
  if (v.includes('@')) v = v.slice(0, v.indexOf('@'));
  if (!v) return { ok: false, error: 'Enter the first part of the address, for example onboarding or hr.' };
  if (!LOCAL_RE.test(v) || v.includes('..')) {
    return { ok: false, error: 'Use only letters, numbers, dots, dashes or underscores, for example onboarding or people-team.' };
  }
  return { ok: true, value: v };
}

/** Empty means "use the company name". */
export function validateSenderName(input: string): Check {
  const v = input.replace(/\s+/g, ' ').trim();
  if (!v) return { ok: true, value: '' };
  if (v.length > 60) return { ok: false, error: 'Sender name must be at most 60 characters.' };
  if (/[<>"]/.test(v)) return { ok: false, error: 'Sender name cannot contain < > or " characters.' };
  return { ok: true, value: v };
}

/** Empty means "no reply-to address". */
export function validateReplyTo(input: string): Check {
  if (!input.trim()) return { ok: true, value: '' };
  const r = validateEmail(input);
  if (!r.ok) return { ok: false, error: 'Enter a valid reply-to email address, or leave it empty.' };
  return r;
}

function cleanName(s: string): string {
  return s.replace(/[\r\n\t]/g, ' ').replace(/[<>"\\]/g, '').replace(/\s+/g, ' ').trim().slice(0, 80);
}

/** Splits "Rampup <onboarding@resend.dev>" into its parts. */
export function parseAddress(from: string): { name: string; email: string } {
  const m = from.match(/^\s*"?([^"<]*?)"?\s*<([^>]+)>\s*$/);
  if (m) return { name: m[1].trim(), email: m[2].trim() };
  return { name: '', email: from.trim() };
}

export function formatFrom(name: string, email: string): string {
  const n = cleanName(name);
  return n ? `"${n}" <${email}>` : email;
}

export type SenderInput = {
  companyName: string;
  senderName?: string | null;
  replyTo?: string | null;
  fromEmail?: string | null; // only set when the company's own domain is verified
};

export type Sender = { from: string; replyTo?: string; fallbackFrom?: string };

/**
 * How emails to a company's new people are sent.
 * Verified own domain: "Acme People" <onboarding@acme.com>, with Rampup's address kept as a fallback.
 * Otherwise: "Acme People via Rampup" <Rampup's address>.
 */
export function senderFor(input: SenderInput, defaultFrom: string): Sender {
  const name = cleanName(input.senderName || input.companyName) || 'Rampup';
  const rampup = parseAddress(defaultFrom).email;
  const viaRampup = formatFrom(`${name} via Rampup`, rampup);
  const replyTo = input.replyTo?.trim() || undefined;
  if (input.fromEmail) return { from: formatFrom(name, input.fromEmail), replyTo, fallbackFrom: viaRampup };
  return { from: viaRampup, replyTo };
}

export type DnsRecord = { type: string; name: string; value: string; priority: number | null; status: string };

/** Keeps only the fields we show, from whatever shape Resend returns. */
export function normalizeRecords(raw: unknown): DnsRecord[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((r): r is Record<string, unknown> => !!r && typeof r === 'object')
    .map((r) => ({
      type: String(r.type ?? ''),
      name: String(r.name ?? ''),
      value: String(r.value ?? ''),
      priority: typeof r.priority === 'number' ? r.priority : null,
      status: String(r.status ?? ''),
    }))
    .filter((r) => r.type && r.value);
}

export function domainStatusLabel(status: string): { label: string; tone: 'ok' | 'wait' | 'bad' } {
  switch (status) {
    case 'verified':
      return { label: 'Verified', tone: 'ok' };
    case 'failed':
    case 'partially_failed':
      return { label: 'Not verified: records missing or wrong', tone: 'bad' };
    case 'temporary_failure':
      return { label: 'Temporary problem, checking again', tone: 'wait' };
    case 'missing':
      return { label: 'Disconnected, please remove and add again', tone: 'bad' };
    case 'partially_verified':
      return { label: 'Partly verified, waiting for the rest', tone: 'wait' };
    default:
      return { label: 'Waiting for the DNS records', tone: 'wait' };
  }
}

/** Plain-text instructions a non-technical admin can forward to their IT person. */
export function itInstructions(domain: string, records: DnsRecord[], companyName: string): string {
  const lines = [
    `Hi,`,
    '',
    `${companyName} uses Rampup to onboard new people, and we want its emails to come from our own domain, ${domain}.`,
    `Please add these DNS records where ${domain} is managed (for example Cloudflare, GoDaddy or your domain registrar):`,
    '',
    ...records.flatMap((r, i) => [
      `${i + 1}. Type: ${r.type}`,
      `   Name / Host: ${r.name}`,
      `   Value: ${r.value}`,
      ...(r.priority !== null ? [`   Priority: ${r.priority}`] : []),
      '',
    ]),
    'Notes:',
    `- Some providers add ".${domain}" to the name automatically. If yours does, enter only the name shown above.`,
    '- These records only allow sending on our behalf. They do not change our website or our existing email.',
    '- Changes can take from a few minutes to a few hours to be picked up.',
    '',
    'Thank you!',
  ];
  return lines.join('\n');
}
