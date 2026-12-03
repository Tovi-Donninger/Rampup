import { NextResponse, type NextRequest } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { buildReminderEmails, type Candidate } from '@/lib/reminders';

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
  const { data, error } = await supabase.rpc('reminder_candidates');
  if (error) {
    console.error('reminders: could not load candidates', error.message);
    return NextResponse.json({ ok: false, error: 'database error' }, { status: 500 });
  }

  const appUrl =
    process.env.APP_URL ||
    (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : request.nextUrl.origin);
  const from = process.env.RESEND_FROM || 'Rampup <onboarding@resend.dev>';
  const emails = buildReminderEmails((data ?? []) as Candidate[], appUrl);

  const sentTaskIds: string[] = [];
  let sent = 0;
  let failed = 0;
  for (const e of emails) {
    try {
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: `Bearer ${resendKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ from, to: [e.to], subject: e.subject, html: e.html, text: e.text }),
      });
      if (res.ok) {
        sent += 1;
        sentTaskIds.push(...e.taskIds);
      } else {
        failed += 1;
        console.error('reminders: email rejected', res.status, (await res.text()).slice(0, 300));
      }
    } catch (err) {
      failed += 1;
      console.error('reminders: email failed', err instanceof Error ? err.message : err);
    }
  }

  if (sentTaskIds.length) {
    const { error: markErr } = await supabase.rpc('mark_reminded', { p_task_ids: sentTaskIds });
    if (markErr) console.error('reminders: could not record sent reminders', markErr.message);
  }

  return NextResponse.json({ ok: failed === 0, emails: emails.length, sent, failed });
}
