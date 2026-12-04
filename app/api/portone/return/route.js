// app/api/portone/return/route.js
//
// Where the buyer lands after the PortOne payment window. Desktop: the
// client navigates here after requestPayment resolves. Mobile: PortOne
// redirects here (redirectUrl) with paymentId, and with code/message when
// the payment failed or was cancelled. Either way nothing is trusted from
// the URL: the payment is re-fetched from PortOne and its status and
// amount are checked before anything is activated.
import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';
import { findOrder, settlePortonePayment } from '@/lib/portoneSettle';

// Redirect within whatever deployment served this request (prod or a
// preview URL), never NEXT_PUBLIC_SITE_URL.
function redirectTo(request, path) {
  return NextResponse.redirect(`${new URL(request.url).origin}${path}`, 303);
}

function failPath(kind, reason, message) {
  const r = encodeURIComponent(reason) + (message ? `&message=${encodeURIComponent(message.slice(0, 200))}` : '');
  return kind === 'tier'
    ? `/dashboard?tab=pricing&tier=failed&reason=${r}`
    : `/dashboard?payment=failed&reason=${r}`;
}

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const paymentId = searchParams.get('paymentId');
  const errorCode = searchParams.get('code');

  if (!paymentId) {
    return redirectTo(request, failPath('premium', 'missing_params'));
  }

  const db = getSupabaseAdmin();
  let found;
  try {
    found = await findOrder(db, paymentId);
  } catch (err) {
    console.error('PortOne return: order lookup failed', paymentId, err);
    return redirectTo(request, failPath('premium', 'order_lookup_failed'));
  }
  if (!found) {
    return redirectTo(request, failPath('premium', 'order_not_found'));
  }

  if (errorCode) {
    return redirectTo(request, failPath(found.kind, errorCode, searchParams.get('message')));
  }

  const result = await settlePortonePayment(db, paymentId, found);
  if (!result.ok) {
    console.error('PortOne return: settle failed', paymentId, result);
    return redirectTo(request, failPath(found.kind, result.error || 'activation_failed'));
  }

  return redirectTo(
    request,
    found.kind === 'tier' ? '/dashboard?tab=pricing&tier=success' : '/dashboard?payment=success'
  );
}
