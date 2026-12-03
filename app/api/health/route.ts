import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

export async function GET() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) {
    return NextResponse.json({ ok: false, error: 'missing env' }, { status: 503 });
  }
  try {
    const res = await fetch(`${url}/auth/v1/health`, { headers: { apikey: key }, cache: 'no-store' });
    return NextResponse.json({ ok: res.ok, auth: res.status }, { status: res.ok ? 200 : 503 });
  } catch {
    return NextResponse.json({ ok: false, error: 'supabase unreachable' }, { status: 503 });
  }
}
