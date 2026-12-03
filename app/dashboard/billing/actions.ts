'use server';

import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { appUrl } from '@/lib/app-url';
import { isPaidPlanId } from '@/lib/plans';
import { createCheckout, createPortal, ensureProducts, ensureWebhook, polarConfigured, syncCompanyBilling } from '@/lib/polar';

export type RedirectResult = { ok: true; url: string } | { ok: false; error: string };

const NOT_ON = "Billing isn't switched on yet. Please try again later.";
const TRY_AGAIN = 'Something went wrong talking to the payment service. Please try again in a minute.';

async function requireAdmin(): Promise<{ ok: true; companyId: string; email: string | null } | { ok: false; error: string }> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: 'Your session has ended. Please sign in again.' };
  const { data: mem } = await supabase.from('members').select('company_id, role').eq('user_id', user.id).limit(1).maybeSingle();
  if (!mem) return { ok: false, error: 'No company found for your account.' };
  if (mem.role !== 'admin') return { ok: false, error: 'Only admins can change the plan.' };
  return { ok: true, companyId: mem.company_id as string, email: user.email ?? null };
}

export async function startCheckout(planId: string): Promise<RedirectResult> {
  if (!isPaidPlanId(planId)) return { ok: false, error: 'Choose a plan.' };
  const auth = await requireAdmin();
  if (!auth.ok) return auth;
  const admin = createAdminClient();
  if (!admin || !polarConfigured()) return { ok: false, error: NOT_ON };

  // Return links: the address the admin is signed in on. Webhook: the app's fixed main address.
  const base = await appUrl({ sameAsRequest: true });
  // Already paying? Changes go through the billing portal so nobody ends up with two subscriptions.
  const synced = await syncCompanyBilling(admin, auth.companyId);
  if (!synced.ok) {
    console.error('billing: sync before checkout failed', synced.status, synced.message);
    return { ok: false, error: TRY_AGAIN };
  }
  if (synced.data !== 'free') {
    return { ok: false, error: 'You already have a paid plan. Use "Manage billing" to change or cancel it.' };
  }

  const hook = await ensureWebhook(admin, `${await appUrl()}/api/webhooks/polar`);
  if (!hook.ok) console.error('billing: webhook setup failed', hook.status, hook.message); // not fatal: the return page syncs too

  const products = await ensureProducts();
  if (!products.ok) {
    console.error('billing: products failed', products.status, products.message);
    return { ok: false, error: TRY_AGAIN };
  }
  const productId = products.data[planId];
  if (!productId) return { ok: false, error: TRY_AGAIN };

  const checkout = await createCheckout({
    productId,
    companyId: auth.companyId,
    email: auth.email,
    successUrl: `${base}/dashboard/billing?checkout_id={CHECKOUT_ID}`,
    returnUrl: `${base}/dashboard/billing`,
  });
  if (!checkout.ok) {
    console.error('billing: checkout failed', checkout.status, checkout.message);
    return { ok: false, error: TRY_AGAIN };
  }
  return { ok: true, url: checkout.data.url };
}

export async function openPortal(): Promise<RedirectResult> {
  const auth = await requireAdmin();
  if (!auth.ok) return auth;
  if (!polarConfigured()) return { ok: false, error: NOT_ON };
  const portal = await createPortal(auth.companyId, `${await appUrl({ sameAsRequest: true })}/dashboard/billing`);
  if (!portal.ok) {
    console.error('billing: portal failed', portal.status, portal.message);
    if (portal.status === 404 || portal.status === 422) return { ok: false, error: 'There is no billing account yet. Choose a plan first.' };
    return { ok: false, error: TRY_AGAIN };
  }
  return { ok: true, url: portal.data.url };
}
