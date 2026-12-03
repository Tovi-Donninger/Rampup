import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { PLANS, formatPrice, getPlan, planFeatures } from '@/lib/plans';
import { polarConfigured, polarMode, syncCompanyBilling } from '@/lib/polar';
import { ChoosePlan, ManageBilling } from './billing-buttons';

export const dynamic = 'force-dynamic';

function fmtDate(ts: string) {
  return new Date(ts).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' });
}

export default async function BillingPage({ searchParams }: { searchParams: Promise<{ checkout_id?: string }> }) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');
  const { data: mem } = await supabase.from('members').select('company_id, role').eq('user_id', user.id).limit(1).maybeSingle();
  if (!mem) redirect('/dashboard');
  const isAdmin = mem.role === 'admin';
  const { checkout_id } = await searchParams;

  // Coming back from Polar's checkout: read the new plan from Polar now instead of waiting for the webhook.
  let syncNote: string | null = null;
  if (checkout_id && polarConfigured()) {
    const admin = createAdminClient();
    const r = admin ? await syncCompanyBilling(admin, mem.company_id) : null;
    syncNote =
      r?.ok && r.data !== 'free'
        ? 'Thank you! Your payment went through and your new plan is active.'
        : 'Thank you! Your payment is being processed. Your plan updates within a minute: refresh this page shortly.';
  }

  const [usageRes, billRes] = await Promise.all([
    supabase.rpc('plan_usage', { p_company_id: mem.company_id }).maybeSingle(),
    supabase.from('company_billing').select('plan, status, current_period_end, cancel_at_period_end').eq('company_id', mem.company_id).maybeSingle(),
  ]);
  const usage = usageRes.data as { plan: string; active_limit: number | null; active_count: number; custom_domain: boolean } | null;
  if (usageRes.error || !usage) {
    return (
      <main>
        <Link className="back" href="/dashboard">&larr; Dashboard</Link>
        <h1>Billing</h1>
        <p className="error">Could not load your plan. Refresh to try again.</p>
      </main>
    );
  }
  const current = getPlan(usage.plan);
  const bill = billRes.data;
  const hasPaid = current.id !== 'free';
  const configured = polarConfigured();

  return (
    <main className="wide">
      <Link className="back" href="/dashboard">&larr; Dashboard</Link>
      <h1>Billing</h1>
      <p className="sub">Your plan and what it includes. Prices in US dollars; payments are handled by Polar.</p>
      {polarMode() === 'sandbox' && configured && (
        <p className="ok">Test mode: no real money is charged. Use card 4242 4242 4242 4242, any future date and any CVC.</p>
      )}
      {syncNote && <p className="ok" role="status">{syncNote}</p>}

      <div className="card">
        <strong>Current plan: {current.name}</strong>
        <p style={{ margin: '8px 0 0' }}>
          Active onboardings: {usage.active_count} of {usage.active_limit ?? 'unlimited'}
          {usage.active_limit !== null && usage.active_count >= usage.active_limit && (
            <span className="error"> &middot; limit reached</span>
          )}
        </p>
        {bill?.status === 'past_due' && (
          <p className="error">Your last payment failed. Please update your card in Manage billing to keep your plan.</p>
        )}
        {hasPaid && bill?.current_period_end && (
          <p className="ok">
            {bill.cancel_at_period_end ? `Cancelled: your plan ends on ${fmtDate(bill.current_period_end)}.` : `Renews on ${fmtDate(bill.current_period_end)}.`}
          </p>
        )}
        {isAdmin && hasPaid && configured && <ManageBilling />}
      </div>

      {!configured && <p className="ok" style={{ marginTop: 16 }}>Paid plans aren&apos;t available to buy yet.</p>}
      {!isAdmin && <p className="ok" style={{ marginTop: 16 }}>Only admins can change the plan.</p>}

      <div className="grid" style={{ marginTop: 16, gridTemplateColumns: 'repeat(auto-fit,minmax(190px,1fr))' }}>
        {PLANS.map((p) => (
          <div key={p.id} className="card" style={{ padding: 16, borderColor: p.id === current.id ? 'var(--accent)' : undefined }}>
            <strong>{p.name}</strong>
            <div style={{ fontSize: '1.3rem', fontWeight: 600, margin: '4px 0' }}>{formatPrice(p.priceCents)}</div>
            <p className="ok" style={{ marginTop: 0 }}>{p.blurb}</p>
            <ul style={{ fontSize: '.85rem', margin: '8px 0' }}>
              {planFeatures(p).map((f) => <li key={f}>{f}</li>)}
            </ul>
            {p.id === current.id ? (
              <p className="ok"><strong>Your plan</strong></p>
            ) : isAdmin && configured && p.id !== 'free' && !hasPaid ? (
              <ChoosePlan planId={p.id} label={`Choose ${p.name}`} />
            ) : isAdmin && configured && hasPaid ? (
              <p className="ok">Switch or cancel in Manage billing.</p>
            ) : null}
          </div>
        ))}
      </div>
    </main>
  );
}
