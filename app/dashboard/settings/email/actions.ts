'use server';

import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { normalizeDomain, validateLocalPart, validateReplyTo, validateSenderName, normalizeRecords } from '@/lib/email-settings';
import {
  createDomain,
  deleteDomain,
  getDomain,
  listDomains,
  refreshDomain,
  type DomainRow,
  type ResendError,
} from '@/lib/resend-domains';

export type ActionResult = { ok: true; message?: string } | { ok: false; error: string };

const PATH = '/dashboard/settings/email';
const NOT_AVAILABLE = "Custom domains aren't switched on for Rampup yet. Your emails keep going out from Rampup's address in the meantime.";
const TRY_AGAIN = 'Something went wrong talking to the email service. Please try again in a minute.';
// An unverified claim older than this can be taken over by another company (stops domain squatting).
const STALE_CLAIM_DAYS = 7;

async function requireAdmin(): Promise<{ ok: true; companyId: string; companyName: string } | { ok: false; error: string }> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: 'Your session has ended. Please sign in again.' };
  const { data: mem } = await supabase
    .from('members')
    .select('company_id, role, companies(name)')
    .eq('user_id', user.id)
    .limit(1)
    .maybeSingle();
  if (!mem) return { ok: false, error: 'No company found for your account.' };
  if (mem.role !== 'admin') return { ok: false, error: 'Only admins can change email settings.' };
  const co = mem.companies as unknown as { name: string } | { name: string }[] | null;
  const companyName = (Array.isArray(co) ? co[0]?.name : co?.name) ?? 'Your company';
  return { ok: true, companyId: mem.company_id as string, companyName };
}

function explain(err: ResendError, context: string): string {
  console.error(`email-domain: ${context}`, err.status, err.kind, err.message);
  if (err.kind === 'not_enabled') return NOT_AVAILABLE;
  if (err.kind === 'invalid') return 'The email service did not accept that domain. Check the spelling and try again.';
  return TRY_AGAIN;
}

export async function saveSender(senderNameInput: string, replyToInput: string): Promise<ActionResult> {
  const auth = await requireAdmin();
  if (!auth.ok) return auth;
  const name = validateSenderName(String(senderNameInput ?? ''));
  if (!name.ok) return name;
  const reply = validateReplyTo(String(replyToInput ?? ''));
  if (!reply.ok) return reply;

  try {
    const supabase = await createClient();
    const { error } = await supabase
      .from('companies')
      .update({ email_sender_name: name.value || null, email_reply_to: reply.value || null })
      .eq('id', auth.companyId);
    if (error) {
      console.error('email-settings: save sender failed', error.message);
      return { ok: false, error: 'Could not save. Please try again.' };
    }
  } catch {
    return { ok: false, error: 'Could not reach the server. Please try again.' };
  }
  revalidatePath(PATH);
  return { ok: true, message: 'Saved.' };
}

export async function addDomain(domainInput: string): Promise<ActionResult> {
  const auth = await requireAdmin();
  if (!auth.ok) return auth;
  const d = normalizeDomain(String(domainInput ?? ''));
  if (!d.ok) return d;
  const domain = d.value;

  const admin = createAdminClient();
  if (!admin) return { ok: false, error: NOT_AVAILABLE };

  const supabase = await createClient();
  const { data: usage } = await supabase.rpc('plan_usage', { p_company_id: auth.companyId }).maybeSingle();
  if (!(usage as { custom_domain?: boolean } | null)?.custom_domain) {
    return { ok: false, error: 'Sending from your own domain is included in the Team and Business plans. You can upgrade on the Billing page.' };
  }

  const { data: mine } = await admin.from('company_email_domains').select('domain').eq('company_id', auth.companyId).maybeSingle();
  if (mine) return { ok: false, error: `Your company already has ${mine.domain} connected. Remove it first to use a different domain.` };

  const { data: other } = await admin
    .from('company_email_domains')
    .select('company_id, resend_domain_id, status, created_at')
    .eq('domain', domain)
    .maybeSingle();
  if (other) {
    const stale = Date.now() - new Date(other.created_at as string).getTime() > STALE_CLAIM_DAYS * 86400000;
    if (other.status === 'verified' || !stale) {
      return {
        ok: false,
        error: `${domain} is already being used by another Rampup account. If it belongs to your company, contact Rampup support.`,
      };
    }
    // Abandoned, never-verified claim: free the domain.
    const del = await deleteDomain(other.resend_domain_id as string);
    if (!del.ok && del.kind !== 'not_found') return { ok: false, error: explain(del, 'free stale claim') };
    await admin.from('company_email_domains').delete().eq('company_id', other.company_id);
  }

  let created = await createDomain(domain);
  if (!created.ok && created.kind === 'exists') {
    // Already in our Resend account but not linked to any company (e.g. an earlier attempt half-finished): reuse it.
    const list = await listDomains();
    const found = list.ok ? (list.data.data ?? []).find((x) => x.name === domain) : undefined;
    if (found) {
      const { data: linked } = await admin.from('company_email_domains').select('company_id').eq('resend_domain_id', found.id).maybeSingle();
      if (!linked) created = await getDomain(found.id);
    }
  }
  if (!created.ok) return { ok: false, error: explain(created, 'create') };

  const { error } = await admin.from('company_email_domains').insert({
    company_id: auth.companyId,
    domain,
    resend_domain_id: created.data.id,
    status: created.data.status || 'not_started',
    records: normalizeRecords(created.data.records),
    checked_at: new Date().toISOString(),
  });
  if (error) {
    console.error('email-domain: save failed', error.message);
    await deleteDomain(created.data.id);
    return { ok: false, error: 'Could not save the domain. Please try again.' };
  }
  revalidatePath(PATH);
  return { ok: true, message: `${domain} added. Now add the DNS records below.` };
}

async function loadMine(companyId: string) {
  const admin = createAdminClient();
  if (!admin) return { admin: null, row: null };
  const { data } = await admin
    .from('company_email_domains')
    .select('company_id, domain, resend_domain_id, status, verified_at, checked_at')
    .eq('company_id', companyId)
    .maybeSingle();
  return { admin, row: data as (DomainRow & { checked_at: string | null }) | null };
}

export async function checkDomain(): Promise<ActionResult> {
  const auth = await requireAdmin();
  if (!auth.ok) return auth;
  const { admin, row } = await loadMine(auth.companyId);
  if (!admin) return { ok: false, error: NOT_AVAILABLE };
  if (!row) return { ok: false, error: 'No domain is connected.' };
  if (row.checked_at && Date.now() - new Date(row.checked_at).getTime() < 10000) {
    return { ok: true, message: 'Checked a moment ago. Give it a little longer before checking again.' };
  }
  const r = await refreshDomain(admin, row, true);
  if (!r.ok) return { ok: false, error: explain(r, 'check') };
  revalidatePath(PATH);
  if (r.status === 'verified') return { ok: true, message: `${row.domain} is verified.` };
  return { ok: true, message: 'Checked. Not verified yet: DNS changes can take up to a few hours. We also check automatically every day.' };
}

export async function setFromAddress(localPartInput: string): Promise<ActionResult> {
  const auth = await requireAdmin();
  if (!auth.ok) return auth;
  const v = validateLocalPart(String(localPartInput ?? ''));
  if (!v.ok) return v;
  const { admin, row } = await loadMine(auth.companyId);
  if (!admin) return { ok: false, error: NOT_AVAILABLE };
  if (!row) return { ok: false, error: 'No domain is connected.' };
  const { error } = await admin.from('company_email_domains').update({ from_local_part: v.value }).eq('company_id', auth.companyId);
  if (error) return { ok: false, error: 'Could not save. Please try again.' };
  revalidatePath(PATH);
  return { ok: true, message: `Saved. Emails will come from ${v.value}@${row.domain} once the domain is verified.` };
}

export async function removeDomain(): Promise<ActionResult> {
  const auth = await requireAdmin();
  if (!auth.ok) return auth;
  const { admin, row } = await loadMine(auth.companyId);
  if (!admin) return { ok: false, error: NOT_AVAILABLE };
  if (!row) return { ok: true };
  const del = await deleteDomain(row.resend_domain_id);
  if (!del.ok && del.kind !== 'not_found') return { ok: false, error: explain(del, 'remove') };
  const { error } = await admin.from('company_email_domains').delete().eq('company_id', auth.companyId);
  if (error) return { ok: false, error: 'Could not remove the domain. Please try again.' };
  revalidatePath(PATH);
  return { ok: true, message: `${row.domain} removed. Emails go out from Rampup's address again.` };
}
