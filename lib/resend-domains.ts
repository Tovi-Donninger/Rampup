// Server-only helpers for Resend's domain API. Adding domains needs a Resend key with Full access:
// RESEND_FULL_ACCESS_KEY if set, otherwise RESEND_API_KEY (which may be a sending-only key).
import type { SupabaseClient } from '@supabase/supabase-js';
import { normalizeRecords } from './email-settings';

const API = 'https://api.resend.com';

export type ResendError = {
  ok: false;
  kind: 'not_enabled' | 'exists' | 'not_found' | 'invalid' | 'error';
  status: number;
  message: string;
};
export type ResendResult<T> = { ok: true; data: T } | ResendError;
export type ResendDomain = { id: string; name: string; status: string; records?: unknown };

export function domainsKey(): string | undefined {
  return process.env.RESEND_FULL_ACCESS_KEY || process.env.RESEND_API_KEY || undefined;
}

export function classifyResendError(status: number, name: string, message: string): ResendError['kind'] {
  const text = `${name} ${message}`;
  if (/already|registered|exists/i.test(text)) return 'exists';
  if (status === 401 || /restricted|api[_ ]?key|permission/i.test(text)) return 'not_enabled';
  if (status === 404) return 'not_found';
  if (status === 400 || status === 422) return 'invalid';
  if (status === 403) return 'not_enabled';
  return 'error';
}

async function call<T>(method: string, path: string, body?: unknown): Promise<ResendResult<T>> {
  const key = domainsKey();
  if (!key) return { ok: false, kind: 'not_enabled', status: 0, message: 'RESEND key not set' };
  try {
    const res = await fetch(API + path, {
      method,
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: 'no-store',
    });
    const text = await res.text();
    let json: Record<string, unknown> | null = null;
    try {
      json = text ? (JSON.parse(text) as Record<string, unknown>) : null;
    } catch {
      json = null;
    }
    if (res.ok) return { ok: true, data: (json ?? {}) as T };
    const message = String(json?.message ?? text).slice(0, 300);
    return { ok: false, kind: classifyResendError(res.status, String(json?.name ?? ''), message), status: res.status, message };
  } catch (err) {
    return { ok: false, kind: 'error', status: 0, message: err instanceof Error ? err.message : String(err) };
  }
}

const enc = encodeURIComponent;
export const createDomain = (name: string) => call<ResendDomain>('POST', '/domains', { name });
export const getDomain = (id: string) => call<ResendDomain>('GET', `/domains/${enc(id)}`);
export const verifyDomain = (id: string) => call<unknown>('POST', `/domains/${enc(id)}/verify`);
export const deleteDomain = (id: string) => call<unknown>('DELETE', `/domains/${enc(id)}`);
export const listDomains = () => call<{ data?: ResendDomain[] }>('GET', '/domains');

export type DomainRow = {
  company_id: string;
  domain: string;
  resend_domain_id: string;
  status: string;
  verified_at: string | null;
};

/**
 * Asks Resend for the domain's latest status and saves it. `askToVerify` also asks Resend to check the DNS now.
 * Uses the admin (service role) client: companies can't write this table themselves.
 */
export async function refreshDomain(
  admin: SupabaseClient,
  row: DomainRow,
  askToVerify: boolean,
): Promise<{ ok: true; status: string } | ResendError> {
  if (askToVerify) {
    const v = await verifyDomain(row.resend_domain_id);
    if (!v.ok && v.kind !== 'not_found') return v;
  }
  const g = await getDomain(row.resend_domain_id);
  const now = new Date().toISOString();
  if (!g.ok) {
    if (g.kind === 'not_found') {
      // Deleted on Resend's side: stop using it.
      await admin.from('company_email_domains').update({ status: 'missing', verified_at: null, checked_at: now }).eq('company_id', row.company_id);
      return { ok: true, status: 'missing' };
    }
    return g;
  }
  const status = String(g.data.status || 'pending');
  const update: Record<string, unknown> = { status, checked_at: now };
  const records = normalizeRecords(g.data.records);
  if (records.length) update.records = records;
  update.verified_at = status === 'verified' ? row.verified_at ?? now : null;
  const { error } = await admin.from('company_email_domains').update(update).eq('company_id', row.company_id);
  if (error) return { ok: false, kind: 'error', status: 0, message: error.message };
  return { ok: true, status };
}
