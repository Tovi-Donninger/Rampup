import { NextResponse, type NextRequest } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { companyIdFromEvent, getWebhookSecret, polarConfigured, syncCompanyBilling, verifyWebhookSignature } from '@/lib/polar';

export const dynamic = 'force-dynamic';

// Polar calls this when a subscription changes. We never trust the payload itself: it only tells us which
// company to re-check, and the plan is then read straight from Polar's API. The signature is checked too.
export async function POST(request: NextRequest) {
  const admin = createAdminClient();
  if (!admin || !polarConfigured()) return NextResponse.json({ ok: false, error: 'not configured' }, { status: 503 });

  const body = await request.text();
  const secret = await getWebhookSecret(admin);
  if (
    secret &&
    !verifyWebhookSignature(
      secret,
      {
        id: request.headers.get('webhook-id'),
        timestamp: request.headers.get('webhook-timestamp'),
        signature: request.headers.get('webhook-signature'),
      },
      body,
    )
  ) {
    return NextResponse.json({ ok: false, error: 'bad signature' }, { status: 401 });
  }

  let event: unknown;
  try {
    event = JSON.parse(body);
  } catch {
    return NextResponse.json({ ok: false, error: 'bad json' }, { status: 400 });
  }

  const companyId = companyIdFromEvent(event);
  if (!companyId) return NextResponse.json({ ok: true, ignored: true }, { status: 202 });
  const { data: company } = await admin.from('companies').select('id').eq('id', companyId).maybeSingle();
  if (!company) return NextResponse.json({ ok: true, ignored: true }, { status: 202 });

  const r = await syncCompanyBilling(admin, companyId);
  if (!r.ok) {
    console.error('polar webhook: sync failed', r.status, r.message);
    return NextResponse.json({ ok: false }, { status: 500 }); // Polar retries
  }
  return NextResponse.json({ ok: true });
}
