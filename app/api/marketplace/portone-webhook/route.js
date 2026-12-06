// Reliability backstop for the browser flow: register this URL in the PortOne
// console. It fires even if the buyer closes the tab right after paying. The
// payload is only used as a prompt: the real payment is re-fetched from
// PortOne inside activateMarketplaceOrder, and activation is idempotent, so
// racing the browser route is safe. Answers 200 for final outcomes and 500
// for transient ones, so PortOne retries a payment that is paid but not yet
// activated.
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';
import { activateMarketplaceOrder } from '@/lib/marketplaceOrders';

const ack = () => new Response('OK', { status: 200 });
// Transient failures: answer 5xx so PortOne retries. Everything else is final.
const RETRYABLE = new Set(['payment_lookup_failed', 'activation_failed']);

export async function POST(request) {
  try {
    const payload = await request.json().catch(() => ({}));
    const paymentId = payload?.data?.paymentId;
    // Other products (if any) share the PortOne store; only handle ours.
    if (typeof paymentId !== 'string' || !paymentId.startsWith('mp-')) return ack();

    const result = await activateMarketplaceOrder({ db: getSupabaseAdmin(), orderId: paymentId });
    if (!result.ok && RETRYABLE.has(result.error)) {
      console.error('marketplace webhook: transient failure, asking PortOne to retry', paymentId, result.error);
      return new Response('RETRY', { status: 500 });
    }
    if (!result.ok && result.error !== 'not_paid') {
      console.error('marketplace webhook: activation failed', paymentId, result.error);
    }
  } catch (err) {
    console.error('marketplace webhook:', err);
    return new Response('RETRY', { status: 500 });
  }
  return ack();
}
