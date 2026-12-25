// Where the buyer lands after the PortOne payment window (a top-level GET,
// both on desktop after the SDK resolves and on mobile via redirectUrl).
// Confirms the payment with PortOne, activates the product, then sends the
// buyer back to the dashboard.
import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';
import { activatePortOneOrder, findOrder } from '@/lib/portoneActivation';

// Redirect within whichever deployment served this request (prod or preview).
const siteUrl = (request) => new URL(request.url).origin;

function destination(request, kind, ok, reason) {
  const base = siteUrl(request);
  const r = encodeURIComponent(reason || '');
  if (kind === 'marketplace') {
    return ok ? `${base}/dashboard?tab=purchases` : `${base}/marketplace?payment=failed&reason=${r}`;
  }
  const param = kind === 'plus' ? 'tier' : 'payment';
  return ok
    ? `${base}/dashboard?tab=pricing&${param}=success`
    : `${base}/dashboard?tab=pricing&${param}=failed&reason=${r}`;
}

// On mobile a closed or declined payment only shows up here.
async function recordFailure(db, order, reason) {
  if (!order || order.status !== 'pending') return;
  const { error } = await db.from('payment_events').insert({
    event: 'checkout_failed',
    reason: reason.slice(0, 300),
    order_ref: order.id,
    teacher_id: order.teacher_id,
    user_id: order.user_id,
    product: order.product,
    method: order.method,
    amount: order.amount,
    is_test: order.is_test,
  });
  if (error) console.error('portone complete: failure not recorded', error);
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
      const db = getSupabaseAdmin();
      const found = await findOrder(db, orderId);
      kind = found.kind;
      await recordFailure(db, found.order, `${failCode}: ${searchParams.get('message') || ''}`);
    } catch (err) {
      console.error('portone complete: failure lookup failed', err);
    }
    return NextResponse.redirect(destination(request, kind || 'premium', false, 'cancelled'), 303);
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
