import { headers } from 'next/headers';

async function requestOrigin(): Promise<string> {
  const h = await headers();
  const host = h.get('x-forwarded-host') || h.get('host') || 'localhost:3000';
  const proto = h.get('x-forwarded-proto') || (host.startsWith('localhost') ? 'http' : 'https');
  return `${proto}://${host}`;
}

/**
 * The public address of the app, for links sent to Polar and in emails.
 * With `sameAsRequest`, uses the address the signed-in person is on right now: sign-in only works on the
 * domain it happened on, so sending them back to a different alias of the same app would log them out.
 */
export async function appUrl(opts: { sameAsRequest?: boolean } = {}): Promise<string> {
  if (opts.sameAsRequest) return requestOrigin();
  if (process.env.APP_URL) return process.env.APP_URL.replace(/\/$/, '');
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`;
  return requestOrigin();
}
