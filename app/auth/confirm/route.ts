import { NextResponse, type NextRequest } from 'next/server';
import type { EmailOtpType } from '@supabase/supabase-js';
import { createClient } from '@/lib/supabase/server';
import { nextFrom } from '@/lib/site';

// Links in Supabase's emails (confirm sign-up, reset password) point here with a one-time token_hash.
// Unlike the ?code= flow, this works even when the email is opened in a different browser or on a phone.
// The email templates pass {{ .RedirectTo }} as redirect_to; we only take its `next` page, on this site.
const TYPES: EmailOtpType[] = ['signup', 'email', 'recovery', 'invite', 'magiclink', 'email_change'];

export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const tokenHash = searchParams.get('token_hash');
  const type = searchParams.get('type') as EmailOtpType | null;
  if (tokenHash && type && TYPES.includes(type)) {
    const supabase = await createClient();
    const { error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash });
    if (!error) return NextResponse.redirect(`${origin}${nextFrom(searchParams.get('redirect_to'), type)}`);
  }
  return NextResponse.redirect(`${origin}/login?error=confirm`);
}
