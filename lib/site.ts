// One place for the product name and public contact details (used by the home, legal and email texts).
export const SITE = {
  name: 'Rampup',
  domain: 'getrampup.com',
  tagline: 'Onboarding that gets new people productive faster.',
  // Who runs the service, as shown in the Terms and Privacy Policy.
  operator: process.env.NEXT_PUBLIC_LEGAL_OPERATOR || 'the operator of Rampup',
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
