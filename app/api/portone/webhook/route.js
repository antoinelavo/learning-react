// app/api/portone/webhook/route.js
//
// Reliability backstop for the return route: register this URL in the
// PortOne console (event "Transaction.Paid") so a payment still activates
// when the buyer's browser never comes back. The signature is verified,
// and the payment is then re-fetched from PortOne rather than trusting the
// body. Activation is idempotent, so racing the return route is safe.
//
// 2xx tells PortOne to stop retrying. Only a bad signature (400) or a
// transient failure worth retrying (500) answers otherwise.
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';
import { verifyWebhook } from '@/lib/portone';
import { findOrder, settlePortonePayment, isRetryable } from '@/lib/portoneSettle';

function ack() {
  return new Response('OK', { status: 200 });
}

export async function POST(request) {
  const rawBody = await request.text();

  if (!verifyWebhook(rawBody, request.headers)) {
    return new Response('invalid signature', { status: 400 });
  }

  try {
    const payload = JSON.parse(rawBody);
    const paymentId = payload?.data?.paymentId;
    if (payload?.type !== 'Transaction.Paid' || !paymentId) {
      return ack();
    }

    const db = getSupabaseAdmin();
    const found = await findOrder(db, paymentId);
    if (!found) {
      console.error('PortOne webhook: order not found for', paymentId);
      return ack();
    }

    const result = await settlePortonePayment(db, paymentId, found);
    if (!result.ok) {
      console.error('PortOne webhook: settle failed', paymentId, result);
      if (isRetryable(result)) {
        return new Response('retry', { status: 500 });
      }
    }
  } catch (err) {
    console.error('PortOne webhook: unhandled error', err);
    return new Response('retry', { status: 500 });
  }

  return ack();
}
