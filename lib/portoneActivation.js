// Server-only. Brings our records in line with what PortOne says about a
// payment: turns the product on when it is paid, and records money given back.
// Shared by the browser return route (/api/portone/complete), the webhook
// (/api/portone/webhook) and the admin refund route, so whichever arrives
// first does the work and the others find it done.
//
// The order id is the PortOne paymentId. 플러스 and premium orders live in
// `orders` and change only through the database functions fulfil_order and
// record_refund. Marketplace orders have their own table and code.
import { getPayment, cancelPayment } from '@/lib/portone';
import { activateMarketplaceOrder } from '@/lib/marketplaceOrders';

const REFUND_STATUSES = ['CANCELLED', 'PARTIAL_CANCELLED'];

// { kind: 'plus' | 'premium' | 'marketplace' | null, order?, lookupFailed? }
export async function findOrder(db, orderId) {
  if (!orderId || typeof orderId !== 'string') return { kind: null };
  const { data: mp, error: e1 } = await db.from('marketplace_orders').select('id').eq('order_id', orderId).maybeSingle();
  if (mp) return { kind: 'marketplace' };
  const { data: order, error: e2 } = await db.from('orders').select('*').eq('order_id', orderId).maybeSingle();
  if (order) return { kind: order.product, order };
  // No match: tell "unknown order" apart from "the database failed".
  return { kind: null, lookupFailed: Boolean(e1 || e2) };
}

async function logEvent(db, order, event, reason = null) {
  const { error } = await db.from('payment_events').insert({
    event,
    reason,
    order_ref: order.id,
    teacher_id: order.teacher_id,
    user_id: order.user_id,
    product: order.product,
    method: order.method,
    amount: order.amount,
    is_test: order.is_test,
  });
  // 23505: this one-off step is already recorded.
  if (error && error.code !== '23505') console.error('payment event not recorded', event, order.order_id, error);
}

// Records what PortOne has refunded on this payment. Removes access only when
// the whole amount came back.
export async function syncRefund({ db, order, payment, reason, actor = null }) {
  const total = payment.status === 'CANCELLED' ? order.amount : Number(payment.amount?.cancelled || 0);
  if (!total) return { ok: true, result: 'already' };
  const { data, error } = await db.rpc('record_refund', {
    p_order_id: order.order_id,
    p_total: total,
    p_reason: reason || payment.cancellations?.[0]?.reason || 'PortOne 취소',
    p_actor: actor,
  });
  if (error) {
    console.error('record_refund failed', order.order_id, error);
    return { ok: false, retryable: true, error: 'record_refund_failed' };
  }
  return { ok: true, result: data };
}

// The buyer paid but we can't deliver: give the money back instead of keeping it.
async function refundUndeliverable(db, order, reason) {
  await logEvent(db, order, 'fulfil_failed', reason);
  const { ok: cancelled } = await cancelPayment(order.order_id, reason);
  if (!cancelled) {
    console.error('portone: CANCEL FAILED for undeliverable order', order.order_id, reason);
    return { ok: false, error: reason, refunded: false, retryable: true };
  }
  const { error } = await db.rpc('record_refund', {
    p_order_id: order.order_id,
    p_total: order.amount,
    p_reason: reason,
    p_actor: null,
  });
  // The retry finds the payment cancelled at PortOne and records it then.
  if (error) console.error('portone: refund not recorded', order.order_id, error);
  return { ok: false, error: reason, refunded: true, retryable: Boolean(error) };
}

// A marketplace payment cancelled at PortOne (from our admin page or from
// PortOne's website): the order stops giving access to the file. Returns null
// when nothing was cancelled.
async function syncMarketplaceRefund(db, orderId) {
  const { data: mp, error } = await db
    .from('marketplace_orders')
    .select('status')
    .eq('order_id', orderId)
    .maybeSingle();
  if (error) return { ok: false, retryable: true, error: 'lookup_failed' };
  if (!['paid', 'refunded'].includes(mp?.status)) return null;
  const { ok, data: payment } = await getPayment(orderId);
  if (!ok) return { ok: false, retryable: true, error: 'payment_lookup_failed' };
  if (payment.status !== 'CANCELLED') return null;

  if (mp.status === 'paid') {
    const { error: updateError } = await db
      .from('marketplace_orders')
      .update({ status: 'refunded', refunded_at: new Date().toISOString() })
      .eq('order_id', orderId)
      .eq('status', 'paid');
    if (updateError) return { ok: false, retryable: true, error: 'record_refund_failed' };
  }
  const { data: order } = await db.from('orders').select('*').eq('order_id', orderId).maybeSingle();
  if (order) await logEvent(db, order, 'refunded');
  return { ok: false, error: 'refunded' };
}

// Returns { ok, kind, retryable?, error? }. `retryable` means a transient
// failure: the webhook answers 5xx so PortOne retries.
export async function activatePortOneOrder({ db, orderId }) {
  const { kind, order, lookupFailed } = await findOrder(db, orderId);
  if (!kind) {
    if (!orderId) return { ok: false, error: 'missing_order' };
    return lookupFailed
      ? { ok: false, retryable: true, error: 'lookup_failed' }
      : { ok: false, error: 'order_not_found' };
  }

  if (kind === 'marketplace') {
    const refund = await syncMarketplaceRefund(db, orderId);
    if (refund) return { ...refund, kind };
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

  if (REFUND_STATUSES.includes(payment.status)) {
    const synced = await syncRefund({ db, order, payment });
    return { ...synced, ok: false, kind, error: synced.ok ? 'refunded' : synced.error };
  }
  if (payment.status !== 'PAID') return { ok: false, kind, error: 'not_paid' };
  if (order.status === 'paid') return { ok: true, kind, alreadyProcessed: true };
  if (order.status === 'refunded') return { ok: false, kind, error: 'refunded' };
  // Only orders the server priced can be paid through PortOne. Records copied
  // from the old tables carry amounts the browser chose.
  if (order.status !== 'pending' || order.source !== 'site') {
    console.error('portone: payment for an order that cannot be paid', orderId, order.status, order.source);
    await logEvent(db, order, 'fulfil_failed', 'not_payable');
    return { ok: false, kind, error: 'not_payable' };
  }

  if (Number(payment.amount?.total) !== Number(order.amount)) {
    console.error('portone: amount mismatch for order', orderId);
    await logEvent(db, order, 'fulfil_failed', 'amount_mismatch');
    return { ok: false, kind, error: 'amount_mismatch' };
  }
  const channelType = payment.channel?.type === 'LIVE' ? 'LIVE' : 'TEST';
  if (channelType !== 'LIVE' && !order.is_test) {
    console.error('portone: test-channel payment for a real teacher, not unlocking', orderId);
    await logEvent(db, order, 'fulfil_failed', 'test_payment');
    return { ok: false, kind, error: 'test_payment' };
  }

  await logEvent(db, order, 'paid');
  const { data: result, error } = await db.rpc('fulfil_order', {
    p_order_id: orderId,
    p_channel_type: channelType,
    p_pg_tx_id: payment.pgTxId ?? null,
    p_receipt_url: payment.receiptUrl ?? null,
    p_actor: null,
  });
  if (error) {
    console.error('fulfil_order failed', orderId, error);
    await logEvent(db, order, 'fulfil_failed', 'database_error');
    return { ok: false, kind, retryable: true, error: 'activation_failed' };
  }
  if (result === 'fulfilled') return { ok: true, kind };
  if (result === 'already') return { ok: true, kind, alreadyProcessed: true };
  if (result === 'spots_unavailable' || result === 'teacher_missing') {
    return { ...(await refundUndeliverable(db, order, result)), kind };
  }
  return { ok: false, kind, error: result };
}
