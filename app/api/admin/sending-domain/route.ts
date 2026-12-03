import { NextResponse, type NextRequest } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createDomain, getDomain, listDomains, verifyDomain } from '@/lib/resend-domains';
import { normalizeRecords } from '@/lib/email-settings';
import { SITE } from '@/lib/site';

export const dynamic = 'force-dynamic';

// Owner-only setup tool for Rampup's OWN sending domain in Resend (not customers' domains, which live in
// Email settings). Only signed-in users listed in PLATFORM_OWNER_EMAILS may use it.
//   GET  -> current status and the DNS records Resend wants
//   POST -> adds the domain to Resend if missing; POST ?verify=1 asks Resend to check the DNS records now
async function owner(): Promise<boolean> {
  const allowed = (process.env.PLATFORM_OWNER_EMAILS ?? '')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  if (!allowed.length) return false;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return Boolean(user?.email && allowed.includes(user.email.toLowerCase()));
}

async function find() {
  const list = await listDomains();
  if (!list.ok) return list;
  const hit = (list.data.data ?? []).find((d) => d.name === SITE.domain);
  return { ok: true as const, data: hit ?? null };
}

async function describe(id: string) {
  const d = await getDomain(id);
  if (!d.ok) return NextResponse.json({ ok: false, error: d.message }, { status: 502 });
  return NextResponse.json({ ok: true, id: d.data.id, name: d.data.name, status: d.data.status, records: normalizeRecords(d.data.records) });
}

export async function GET() {
  if (!(await owner())) return NextResponse.json({ ok: false, error: 'not allowed' }, { status: 403 });
  const f = await find();
  if (!f.ok) return NextResponse.json({ ok: false, error: f.message }, { status: 502 });
  if (!f.data) return NextResponse.json({ ok: true, status: 'not_added' });
  return describe(f.data.id);
}

export async function POST(request: NextRequest) {
  if (!(await owner())) return NextResponse.json({ ok: false, error: 'not allowed' }, { status: 403 });
  const f = await find();
  if (!f.ok) return NextResponse.json({ ok: false, error: f.message }, { status: 502 });
  let id = f.data?.id;
  if (!id) {
    const c = await createDomain(SITE.domain);
    if (!c.ok) return NextResponse.json({ ok: false, error: c.message }, { status: 502 });
    id = c.data.id;
  }
  if (request.nextUrl.searchParams.get('verify') === '1') {
    const v = await verifyDomain(id);
    if (!v.ok) return NextResponse.json({ ok: false, error: v.message }, { status: 502 });
  }
  return describe(id);
}
