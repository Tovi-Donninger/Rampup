import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { normalizeRecords, parseAddress, senderFor } from '@/lib/email-settings';
import { SenderForm, DomainSection } from './email-settings';

export const dynamic = 'force-dynamic';

const DEFAULT_FROM = () => process.env.RESEND_FROM || 'Rampup <onboarding@resend.dev>';

export default async function EmailSettingsPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const { data: mem } = await supabase.from('members').select('company_id, role').eq('user_id', user.id).limit(1).maybeSingle();
  if (!mem) redirect('/dashboard');

  if (mem.role !== 'admin') {
    return (
      <main>
        <Link className="back" href="/dashboard">&larr; Dashboard</Link>
        <h1>Email settings</h1>
        <p className="sub">Only admins can change email settings. Ask an admin in your company if something needs changing.</p>
      </main>
    );
  }

  const [coRes, domRes, usageRes] = await Promise.all([
    supabase.from('companies').select('name, email_sender_name, email_reply_to').eq('id', mem.company_id).maybeSingle(),
    supabase
      .from('company_email_domains')
      .select('domain, status, records, from_local_part, checked_at, verified_at')
      .eq('company_id', mem.company_id)
      .maybeSingle(),
    supabase.rpc('plan_usage', { p_company_id: mem.company_id }).maybeSingle(),
  ]);
  const planAllowsDomain = Boolean((usageRes.data as { custom_domain?: boolean } | null)?.custom_domain);

  if (coRes.error || !coRes.data) {
    return (
      <main>
        <Link className="back" href="/dashboard">&larr; Dashboard</Link>
        <h1>Email settings</h1>
        <p className="error">Could not load your settings. Refresh to try again.</p>
      </main>
    );
  }

  const co = coRes.data;
  const dom = domRes.data;
  const verifiedFrom = dom?.status === 'verified' && planAllowsDomain ? `${dom.from_local_part}@${dom.domain}` : null;
  const preview = senderFor(
    { companyName: co.name, senderName: co.email_sender_name, replyTo: co.email_reply_to, fromEmail: verifiedFrom },
    DEFAULT_FROM(),
  );
  const domainsConfigured = Boolean(
    (process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY) &&
      (process.env.RESEND_FULL_ACCESS_KEY || process.env.RESEND_API_KEY),
  );

  return (
    <main className="wide">
      <Link className="back" href="/dashboard">&larr; Dashboard</Link>
      <h1>Email settings</h1>
      <p className="sub">How reminder emails to your new people look. Emails to your own team always come from Rampup.</p>

      <div className="card">
        <strong>Right now, new people see:</strong>
        <p style={{ margin: '8px 0 0' }}>
          From: <code>{preview.from}</code>
          <br />
          Replies go to: <code>{preview.replyTo ?? `${parseAddress(DEFAULT_FROM()).email} (not monitored)`}</code>
        </p>
      </div>

      <div className="card" style={{ marginTop: 16 }}>
        <strong>Sender name and reply-to</strong>
        <SenderForm companyName={co.name} senderName={co.email_sender_name ?? ''} replyTo={co.email_reply_to ?? ''} />
      </div>

      <div className="card" style={{ marginTop: 16 }}>
        <strong>Send from your own domain (optional)</strong>
        <DomainSection
          companyName={co.name}
          configured={domainsConfigured}
          planAllows={planAllowsDomain}
          domain={
            dom
              ? {
                  domain: dom.domain,
                  status: dom.status,
                  records: normalizeRecords(dom.records),
                  localPart: dom.from_local_part,
                  checkedAt: dom.checked_at,
                }
              : null
          }
        />
      </div>
    </main>
  );
}
