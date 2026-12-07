// lib/portoneActivation.js
// Server-only. Confirms a PortOne payment and activates whatever it paid for.
// One entry point shared by the browser return route (/api/portone/complete)
// and the webhook (/api/portone/webhook), so a payment activates exactly once
// no matter which arrives first: each activation function only flips its row
// from `pending` to `paid` once (see CLAUDE.md, "Payments are idempotent").
//
// The order id is the PortOne paymentId. Which product it belongs to is read
// from our own tables (getOrderKind), never from the browser or the id's shape:
//   marketplace_orders.order_id  marketplace order  (lib/marketplaceOrders.js)
//   payments.order_id            플러스 tier
//   payment_request.order_id     premium listing
import { getPayment, cancelPayment } from '@/lib/portone';
import { activatePlusTier } from '@/lib/tierActivation';
import { activatePremium } from '@/lib/premiumActivation';
import { activateMarketplaceOrder } from '@/lib/marketplaceOrders';

// 'marketplace' | 'tier' | 'premium' | null, plus the order row.
export async function getOrderKind(db, orderId) {
  if (!orderId || typeof orderId !== 'string') return { kind: null };
  const { data: mp, error: e1 } = await db.from('marketplace_orders').select('id').eq('order_id', orderId).maybeSingle();
  if (mp) return { kind: 'marketplace' };
  const { data: tier, error: e2 } = await db
    .from('payments')
    .select('id, teacher_id, amount, status')
    .eq('order_id', orderId)
    .maybeSingle();
  if (tier) return { kind: 'tier', order: tier };
  const { data: premium, error: e3 } = await db.from('payment_request').select('*').eq('order_id', orderId).maybeSingle();
  if (premium) return { kind: 'premium', order: premium };
  // No match: distinguish "unknown order" from "the database failed".
  return { kind: null, lookupFailed: Boolean(e1 || e2 || e3) };
}

// Returns { ok, kind, retryable?, error? }. `retryable` means a transient
// failure: the webhook answers 5xx so PortOne retries.
export async function activatePortOneOrder({ db, orderId }) {
  if (!orderId || typeof orderId !== 'string') return { ok: false, error: 'missing_order' };

  const { kind, order, lookupFailed } = await getOrderKind(db, orderId);
  if (!kind) {
    return lookupFailed
      ? { ok: false, kind: 'premium', retryable: true, error: 'lookup_failed' }
      : { ok: false, kind: 'premium', error: 'order_not_found' };
  }

  if (kind === 'marketplace') {
    const result = await activateMarketplaceOrder({ db, orderId });
    return {
      ...result,
      kind,
      retryable: !result.ok && ['payment_lookup_failed', 'activation_failed'].includes(result.error),
    };
  }

  // Never trust the browser or the webhook body: ask PortOne.
  const { ok, data: payment } = await getPayment(orderId);
  if (!ok) return { ok: false, kind, retryable: true, error: 'payment_lookup_failed' };
  if (payment.status !== 'PAID') return { ok: false, kind, error: 'not_paid' };
  if (Number(payment.amount?.total) !== Number(order.amount)) {
    console.error('portone: amount mismatch for order', orderId);
    return { ok: false, kind, error: 'amount_mismatch' };
  }

  const result =
    kind === 'tier'
      ? await activatePlusTier({
          db,
          orderId,
          paymentId: orderId,
          teacherId: order.teacher_id,
          amount: order.amount,
        })
      : await activatePremium({
          db,
          paymentId: orderId,
          teacherId: order.teacher_id,
          teacherName: order.name,
          subjects: order.subjects,
          durationMonths: order.duration_months,
          expectedAmount: order.amount,
          paymentRequestId: order.id,
        });

  // The buyer paid but the product cannot be delivered (the premium spot was
  // taken in the meantime): give the money back instead of keeping it.
  if (!result.ok && result.error === 'spots_unavailable') {
    // The browser route and the webhook can race for the last spot: if the
    // other one already activated this payment, keep it.
    const { data: done } = await db.from('successful_payments').select('payment_id').eq('payment_id', orderId).maybeSingle();
    if (done) return { ok: true, kind, alreadyProcessed: true };
    const { ok: cancelled } = await cancelPayment(orderId, 'Premium spot no longer available');
    console.error('portone: spots unavailable, payment', orderId, cancelled ? 'cancelled' : 'CANCEL FAILED');
    return { ok: false, kind, error: result.error, refunded: cancelled };
  }

  return { ...result, kind, retryable: !result.ok && (result.status ?? 0) >= 500 };
}
