import { NextResponse, type NextRequest } from 'next/server';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { buildReminderEmails, type Candidate, type ReminderEmail } from '@/lib/reminders';
import { domainsKey, refreshDomain, type DomainRow } from '@/lib/resend-domains';
import { polarConfigured, syncCompanyBilling } from '@/lib/polar';

export const dynamic = 'force-dynamic';

// Runs once a day (see vercel.json). Safe to call more than once: each task is emailed at most
// once every 3 days, and the response never contains names or addresses.
export async function GET(request: NextRequest) {
  const cronSecret = process.env.CRON_SECRET;
  if (cronSecret && request.headers.get('authorization') !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ ok: false, error: 'unauthorized' }, { status: 401 });
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY;
  const resendKey = process.env.RESEND_API_KEY;
  const missing = [
    !url && 'NEXT_PUBLIC_SUPABASE_URL',
    !serviceKey && 'SUPABASE_SERVICE_ROLE_KEY',
    !resendKey && 'RESEND_API_KEY',
  ].filter(Boolean);
  if (missing.length) {
    return NextResponse.json({ ok: false, error: 'not configured', missing }, { status: 503 });
  }

  const supabase = createClient(url!, serviceKey!, { auth: { persistSession: false, autoRefreshToken: false } });
  const domains = await refreshDomains(supabase);
  const billing = await resyncLapsedPlans(supabase);
  const { data, error } = await supabase.rpc('reminder_candidates');
  if (error) {
    console.error('reminders: could not load candidates', error.message);
    return NextResponse.json({ ok: false, error: 'database error' }, { status: 500 });
  }

  const appUrl =
    process.env.APP_URL ||
    (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : request.nextUrl.origin);
  const from = process.env.RESEND_FROM || 'Rampup <onboarding@resend.dev>';
  const emails = buildReminderEmails((data ?? []) as Candidate[], appUrl, from);

  const sentTaskIds: string[] = [];
  let sent = 0;
  let failed = 0;
  for (const e of emails) {
    let r = await send(resendKey!, e, e.from);
    // The company's own domain was refused (e.g. its DNS records were removed): send from Rampup instead.
    if (!r.ok && e.fallbackFrom && r.status !== 0 && r.status !== 429) {
      console.error('reminders: company domain refused, using Rampup sender', r.status, r.detail);
      r = await send(resendKey!, e, e.fallbackFrom);
    }
    if (r.ok) {
      sent += 1;
      sentTaskIds.push(...e.taskIds);
    } else {
      failed += 1;
      console.error('reminders: email rejected', r.status, r.detail);
    }
  }

  if (sentTaskIds.length) {
    const { error: markErr } = await supabase.rpc('mark_reminded', { p_task_ids: sentTaskIds });
    if (markErr) console.error('reminders: could not record sent reminders', markErr.message);
  }

  return NextResponse.json({ ok: failed === 0, emails: emails.length, sent, failed, domains, billing });
}

async function send(key: string, e: ReminderEmail, from: string): Promise<{ ok: boolean; status: number; detail: string }> {
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from,
        to: [e.to],
        subject: e.subject,
        html: e.html,
        text: e.text,
        ...(e.replyTo ? { reply_to: e.replyTo } : {}),
      }),
    });
    if (res.ok) return { ok: true, status: res.status, detail: '' };
    return { ok: false, status: res.status, detail: (await res.text()).slice(0, 300) };
  } catch (err) {
    return { ok: false, status: 0, detail: err instanceof Error ? err.message : String(err) };
  }
}

/**
 * Keeps each company's domain status fresh: unverified domains (for their first 30 days) and verified ones
 * (to notice if the records were removed). Returns counts only.
 */
async function refreshDomains(supabase: SupabaseClient): Promise<{ checked: number; failed: number }> {
  if (!domainsKey()) return { checked: 0, failed: 0 };
  const monthAgo = new Date(Date.now() - 30 * 86400000).toISOString();
  const { data, error } = await supabase
    .from('company_email_domains')
    .select('company_id, domain, resend_domain_id, status, verified_at')
    .neq('status', 'missing')
    .or(`status.eq.verified,created_at.gt.${monthAgo}`)
    .order('checked_at', { ascending: true, nullsFirst: true })
    .limit(25);
  if (error) {
    console.error('reminders: could not load domains', error.message);
    return { checked: 0, failed: 1 };
  }
  let checked = 0;
  let failed = 0;
  for (const row of (data ?? []) as DomainRow[]) {
    const r = await refreshDomain(supabase, row, row.status !== 'verified');
    if (r.ok) checked += 1;
    else {
      failed += 1;
      console.error('reminders: domain check failed', r.status, r.kind, r.message);
      if (r.kind === 'not_enabled') break; // sending-only key: nothing else will work either
    }
  }
  return { checked, failed };
}

/** Safety net for missed Polar webhooks: re-checks paid plans whose billing period has passed. */
async function resyncLapsedPlans(supabase: SupabaseClient): Promise<{ checked: number; failed: number }> {
  if (!polarConfigured()) return { checked: 0, failed: 0 };
  const { data, error } = await supabase
    .from('company_billing')
    .select('company_id')
    .neq('plan', 'free')
    .lt('current_period_end', new Date().toISOString())
    .limit(25);
  if (error) {
    console.error('reminders: could not load billing', error.message);
    return { checked: 0, failed: 1 };
  }
  let checked = 0;
  let failed = 0;
  for (const row of data ?? []) {
    const r = await syncCompanyBilling(supabase, row.company_id as string);
    if (r.ok) checked += 1;
    else {
      failed += 1;
      console.error('reminders: billing sync failed', r.status, r.message);
    }
  }
  return { checked, failed };
}
