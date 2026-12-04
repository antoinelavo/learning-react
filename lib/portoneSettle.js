// lib/portoneSettle.js
// Turns a PortOne payment into an activated purchase. Shared by the
// browser return route and the webhook, so whichever arrives first wins
// and the other is a no-op (activatePremium / activatePlusTier are
// idempotent via their pending -> paid guards).
//
// Two purchase types share one PortOne store; the paymentId we generated
// is the order id of exactly one row:
//   payment_request.order_id -> premium listing
//   payments.order_id        -> 플러스 tier
import { getPayment } from '@/lib/portone';
import { activatePremium } from '@/lib/premiumActivation';
import { activatePlusTier } from '@/lib/tierActivation';
import { premiumTotal } from '@/lib/premiumPricing';

// Returns { kind, order }, or null when no order has this id. Throws on a
// database error, so a transient failure is never mistaken for "no such
// order" (the webhook answers 500 and PortOne retries).
export async function findOrder(db, paymentId) {
  const { data: premium, error: premiumError } = await db
    .from('payment_request')
    .select('*')
    .eq('order_id', paymentId)
    .maybeSingle();
  if (premiumError) throw premiumError;
  if (premium) return { kind: 'premium', order: premium };

  const { data: tier, error: tierError } = await db
    .from('payments')
    .select('teacher_id, amount')
    .eq('order_id', paymentId)
    .maybeSingle();
  if (tierError) throw tierError;
  if (tier) return { kind: 'tier', order: tier };

  return null;
}

// Failures that retrying can never fix. Anything else (PortOne or database
// trouble) is transient, so the webhook answers 500 and PortOne retries.
const PERMANENT_ERRORS = new Set(['not_paid', 'amount_mismatch', 'spots_unavailable']);
export function isRetryable(result) {
  return !result.ok && !PERMANENT_ERRORS.has(result.error);
}

// `found` is the result of findOrder(). Returns { ok, status?, error?,
// alreadyProcessed? }. Never activates unless PortOne itself reports the
// payment as PAID for exactly the stored amount.
export async function settlePortonePayment(db, paymentId, found) {
  const { kind, order } = found;

  const { ok, status, data: payment } = await getPayment(paymentId);
  if (!ok) {
    return { ok: false, status: status >= 500 ? 502 : 404, error: 'payment_lookup_failed' };
  }
  if (payment.status !== 'PAID') {
    return { ok: false, status: 402, error: 'not_paid' };
  }
  if (
    Number(payment.amount?.total) !== Number(order.amount) ||
    (payment.currency && payment.currency !== 'KRW')
  ) {
    return { ok: false, status: 400, error: 'amount_mismatch' };
  }

  if (kind === 'premium') {
    const expected = premiumTotal(order.subjects?.length ?? 0, order.duration_months);
    if (Number(order.amount) !== expected) {
      return { ok: false, status: 400, error: 'amount_mismatch' };
    }
    return activatePremium({
      db,
      paymentId,
      teacherId: order.teacher_id,
      teacherName: order.name,
      subjects: order.subjects,
      durationMonths: order.duration_months,
      expectedAmount: order.amount,
      paymentRequestId: order.id,
    });
  }

  return activatePlusTier({
    db,
    orderId: paymentId,
    providerPaymentId: payment.transactionId ?? paymentId,
    teacherId: order.teacher_id,
    amount: Number(payment.amount.total),
  });
}
