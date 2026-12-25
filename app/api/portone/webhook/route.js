// The ONE PortOne webhook for the store (PortOne allows a single URL per
// mode): marketplace orders, 플러스 and premium all arrive here. It is the
// reliability backstop for the browser flow, so it still activates a payment
// if the buyer closes the tab right after paying, and it notices refunds made
// on PortOne's website. The payload is only a prompt: the real payment is
// re-fetched from PortOne before acting.
// Answers 5xx on transient failures so PortOne retries, 200 otherwise.
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';
import { activatePortOneOrder } from '@/lib/portoneActivation';

const ack = () => new Response('OK', { status: 200 });

export async function POST(request) {
  try {
    const payload = await request.json().catch(() => ({}));
    const paymentId = payload?.data?.paymentId;
    if (typeof paymentId !== 'string') return ack();

    const result = await activatePortOneOrder({ db: getSupabaseAdmin(), orderId: paymentId });
    if (!result.ok && result.retryable) {
      console.error('portone webhook: transient failure, asking PortOne to retry', paymentId, result.error);
      return new Response('RETRY', { status: 500 });
    }
    if (!result.ok && !['not_paid', 'order_not_found', 'refunded'].includes(result.error)) {
      console.error('portone webhook: activation failed', paymentId, result.error);
    }
  } catch (err) {
    console.error('portone webhook:', err);
    return new Response('RETRY', { status: 500 });
  }
  return ack();
}
