// Rampup's plans. Prices are the starting hypothesis (see CLAUDE.md) and are easy to change here.
// The limits must match the database functions private.plan_active_limit / plan_allows_custom_domain.

export type PlanId = 'free' | 'starter' | 'team' | 'business';

export type Plan = {
  id: PlanId;
  name: string;
  priceCents: number; // per month, USD
  activeLimit: number | null; // active onboardings at a time; null = unlimited
  customDomain: boolean;
  blurb: string;
};

export const PLANS: Plan[] = [
  { id: 'free', name: 'Free', priceCents: 0, activeLimit: 2, customDomain: false, blurb: 'Try Rampup with a couple of new people.' },
  { id: 'starter', name: 'Starter', priceCents: 1900, activeLimit: 10, customDomain: false, blurb: 'For small teams hiring now and then.' },
  { id: 'team', name: 'Team', priceCents: 4900, activeLimit: 40, customDomain: true, blurb: 'For growing companies. Emails from your own domain.' },
  { id: 'business', name: 'Business', priceCents: 9900, activeLimit: null, customDomain: true, blurb: 'Unlimited onboardings and your own domain.' },
];

export const PAID_PLANS = PLANS.filter((p) => p.priceCents > 0);

export function getPlan(id: string | null | undefined): Plan {
  return PLANS.find((p) => p.id === id) ?? PLANS[0];
}

export function isPaidPlanId(id: unknown): id is Exclude<PlanId, 'free'> {
  return PAID_PLANS.some((p) => p.id === id);
}

export function formatPrice(cents: number): string {
  return cents === 0 ? 'Free' : `$${(cents / 100).toFixed(cents % 100 ? 2 : 0)}/month`;
}

export function planFeatures(p: Plan): string[] {
  return [
    p.activeLimit === null ? 'Unlimited active onboardings' : `Up to ${p.activeLimit} active onboardings at a time`,
    'Templates, portal links, reminders and reports',
    p.customDomain ? 'Reminder emails from your own domain' : 'Reminder emails sent by Rampup',
  ];
}

/** Statuses that keep a paid plan's features on. past_due keeps them while Polar retries the payment. */
export const ACTIVE_STATUSES = ['active', 'trialing', 'past_due'] as const;

export type ActiveSub = {
  id: string;
  status: string;
  product_id: string;
  current_period_end?: string | null;
  cancel_at_period_end?: boolean | null;
};

/**
 * Picks the company's plan from Polar's list of active subscriptions. If there are several (shouldn't happen),
 * the most generous plan wins. Products we don't recognise are ignored.
 */
export function pickSubscription(
  subs: ActiveSub[],
  productPlan: Record<string, PlanId>,
): { plan: PlanId; sub: ActiveSub | null } {
  let best: { plan: PlanId; sub: ActiveSub | null } = { plan: 'free', sub: null };
  const rank = (id: PlanId) => PLANS.findIndex((p) => p.id === id);
  for (const s of subs) {
    const plan = productPlan[s.product_id];
    if (!plan || !(ACTIVE_STATUSES as readonly string[]).includes(s.status)) continue;
    if (rank(plan) > rank(best.plan)) best = { plan, sub: s };
  }
  return best;
}
