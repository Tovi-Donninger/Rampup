// One place for the product name and public contact details (used by the home, legal and email texts).
export const SITE = {
  name: 'Rampup',
  domain: 'getrampup.com',
  tagline: 'Onboarding that gets new people productive faster.',
  // Who runs the service, as shown in the Terms and Privacy Policy.
  operator: process.env.NEXT_PUBLIC_LEGAL_OPERATOR || 'Tovi Donninger',
  country: 'Israel',
  supportEmail: process.env.NEXT_PUBLIC_SUPPORT_EMAIL || 'support@getrampup.com',
  legalUpdated: 'December 3, 2026',
} as const;

/** Only allows returning to a page on this site (blocks "//evil.com" and "https://..."). */
export function safeNext(input: string | null | undefined, fallback = '/dashboard'): string {
  const v = (input ?? '').trim();
  if (!v.startsWith('/') || v.startsWith('//') || v.startsWith('/\\') || v.length > 300) return fallback;
  return v;
}

/** Where to go after an email link: the `next` page inside Supabase's redirect_to (only pages on this site). */
export function nextFrom(redirectTo: string | null, type: string): string {
  const fallback = type === 'recovery' ? '/reset-password' : '/dashboard';
  if (!redirectTo) return fallback;
  try {
    const u = new URL(redirectTo, 'https://placeholder.invalid');
    return safeNext(u.searchParams.get('next') ?? (u.pathname !== '/' ? u.pathname : null), fallback);
  } catch {
    return fallback;
  }
}
