// Where the buyer lands after the PortOne payment window (a top-level GET,
// both on desktop after the SDK resolves and on mobile via redirectUrl).
// Confirms the payment with PortOne, activates the product, then sends the
// buyer back to the dashboard (same URLs the Toss routes used before).
import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';
import { activatePortOneOrder, getOrderKind } from '@/lib/portoneActivation';

// Redirect within whichever deployment served this request (prod or preview).
const siteUrl = (request) => new URL(request.url).origin;

function destination(request, kind, ok, reason) {
  const base = siteUrl(request);
  const r = encodeURIComponent(reason || '');
  if (kind === 'marketplace') {
    return ok ? `${base}/dashboard?tab=purchases` : `${base}/marketplace?payment=failed&reason=${r}`;
  }
  if (kind === 'tier') {
    return ok
      ? `${base}/dashboard?tab=pricing&tier=success`
      : `${base}/dashboard?tab=pricing&tier=failed&reason=${r}`;
  }
  return ok ? `${base}/dashboard?payment=success` : `${base}/dashboard?payment=failed&reason=${r}`;
}

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  // PortOne adds `paymentId` (and `code`/`message` on failure) on redirect.
  const orderId = searchParams.get('orderId') || searchParams.get('paymentId');
  const failCode = searchParams.get('code');

  if (failCode) {
    // Cancelled or declined before any charge: send the buyer back to the
    // page of whatever they were buying (the dashboard if we can't tell).
    let kind = null;
    try {
      kind = (await getOrderKind(getSupabaseAdmin(), orderId)).kind;
    } catch (err) {
      console.error('portone complete: kind lookup failed', err);
    }
    return NextResponse.redirect(destination(request, kind || 'premium', false, failCode), 303);
  }
  if (!orderId) return NextResponse.redirect(destination(request, 'premium', false, 'missing_params'), 303);

  try {
    const result = await activatePortOneOrder({ db: getSupabaseAdmin(), orderId });
    return NextResponse.redirect(destination(request, result.kind, result.ok, result.error), 303);
  } catch (err) {
    console.error('portone complete:', err);
    return NextResponse.redirect(destination(request, 'premium', false, 'server_error'), 303);
  }
}
