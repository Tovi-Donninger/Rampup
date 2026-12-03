import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

// Lets an admin check that error tracking works. It throws on purpose; Sentry records it through
// onRequestError in instrumentation.ts. The message contains a fake portal link so you can confirm the
// token is replaced with [token] before it reaches Sentry. Admin-only so nobody can flood Sentry.
export async function GET() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ ok: false, error: 'sign in first' }, { status: 401 });
  const { data: mem } = await supabase.from('members').select('role').eq('user_id', user.id).limit(1).maybeSingle();
  if (mem?.role !== 'admin') return NextResponse.json({ ok: false, error: 'admins only' }, { status: 403 });

  throw new Error(`Rampup Sentry test error (safe to ignore). Fake link: /portal/${'ab'.repeat(32)}`);
}
