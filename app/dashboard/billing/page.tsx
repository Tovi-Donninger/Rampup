import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { getCurrentUser } from '@/lib/supabase/user';
import { createAdminClient } from '@/lib/supabase/admin';
import { PLANS, getPlan, planFeatures } from '@/lib/plans';
import { polarConfigured, polarMode, syncCompanyBilling } from '@/lib/polar';
import { ChoosePlan, ManageBilling } from './billing-buttons';
import { IconCheck } from '@/components/icons';

export const dynamic = 'force-dynamic';

function fmtDate(ts: string) {
  return new Date(ts).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' });
}

export default async function BillingPage({ searchParams }: { searchParams: Promise<{ checkout_id?: string }> }) {
  const supabase = await createClient();
  const user = await getCurrentUser();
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
      <div className="page-head">
        <div>
          <h1>Plan &amp; billing</h1>
          <p>Your plan and what it includes. Prices in US dollars; payments are handled by Polar.</p>
        </div>
      </div>
      {polarMode() === 'sandbox' && configured && (
        <p className="alert warn">Test mode: no real money is charged. Use card 4242 4242 4242 4242, any future date and any CVC.</p>
      )}
      {syncNote && <p className="ok" role="status">{syncNote}</p>}

      <div className="card">
        <div className="row" style={{ justifyContent: 'space-between', flexWrap: 'wrap' }}>
          <div>
            <span className="muted" style={{ fontSize: '.85rem', fontWeight: 600 }}>Current plan</span>
            <div style={{ fontSize: '1.5rem', fontWeight: 750 }}>{current.name}</div>
          </div>
          {bill?.status === 'past_due' ? <span className="badge red">Payment failed</span> : <span className="badge teal">{hasPaid ? 'Paid' : 'Free'}</span>}
        </div>
        <div style={{ marginTop: 14 }}>
          <div className="row" style={{ justifyContent: 'space-between', fontSize: '.875rem' }}>
            <span>Active onboardings</span>
            <span>
              <strong>{usage.active_count}</strong> of {usage.active_limit ?? 'unlimited'}
              {usage.active_limit !== null && usage.active_count >= usage.active_limit && <span className="badge red" style={{ marginLeft: 8 }}>Limit reached</span>}
            </span>
          </div>
          {usage.active_limit !== null && (
            <div className="progress sm" style={{ marginTop: 6 }}>
              <span style={{ width: `${Math.min(100, Math.round((usage.active_count / Math.max(1, usage.active_limit)) * 100))}%` }} />
            </div>
          )}
        </div>
        {bill?.status === 'past_due' && (
          <p className="error" role="alert">Your last payment failed. Please update your card in Manage billing to keep your plan.</p>
        )}
        {hasPaid && bill?.current_period_end && (
          <p className="ok">
            {bill.cancel_at_period_end ? `Cancelled: your plan ends on ${fmtDate(bill.current_period_end)}.` : `Renews on ${fmtDate(bill.current_period_end)}.`}
          </p>
        )}
        {isAdmin && hasPaid && configured && <ManageBilling />}
      </div>

      {!configured && <p className="alert info" style={{ marginTop: 16 }}>Paid plans aren&apos;t available to buy yet.</p>}
      {!isAdmin && <p className="ok" style={{ marginTop: 16 }}>Only admins can change the plan.</p>}

      <div className="section-title"><h2>Plans</h2><span className="muted" style={{ fontSize: '.85rem' }}>One flat price per company. Unlimited team members.</span></div>
      <div className="pricing">
        {PLANS.map((p) => (
          <div key={p.id} className={`plan${p.id === current.id ? ' featured' : ''}`}>
            {p.id === current.id && <span className="tag">Your plan</span>}
            <h3>{p.name}</h3>
            <div className="price" style={{ fontSize: '1.8rem' }}>
              {p.priceCents === 0 ? '$0' : `$${p.priceCents / 100}`}<small> /month</small>
            </div>
            <p className="blurb">{p.blurb}</p>
            <ul>
              {planFeatures(p).map((f) => <li key={f}><IconCheck size={15} />{f}</li>)}
            </ul>
            {p.id === current.id ? null : isAdmin && configured && p.id !== 'free' && !hasPaid ? (
              <ChoosePlan planId={p.id} label={`Choose ${p.name}`} />
            ) : isAdmin && configured && hasPaid ? (
              <p className="ok" style={{ margin: 0 }}>Switch or cancel in Manage billing.</p>
            ) : null}
          </div>
        ))}
      </div>
    </main>
  );
}
