// lib/marketplaceOrders.js
// Idempotent activation of a marketplace order after PortOne confirms the
// payment. Called by BOTH the browser's completion route and the webhook, so
// whichever arrives first flips the order from `pending` to `paid` and the
// other becomes a no-op. Keep that guard: the conditional update on
// status = 'pending' is what makes double delivery safe.
import { getPayment, cancelPayment } from '@/lib/portone';
import { sendBuyerReceipt, sendSellerSale } from '@/lib/email/marketplaceEmails';

// `db` is the service-role client. Returns { ok, error?, alreadyPaid? }.
export async function activateMarketplaceOrder({ db, orderId }) {
  const { data: order, error: orderError } = await db
    .from('marketplace_orders')
    .select('*')
    .eq('order_id', orderId)
    .maybeSingle();
  if (orderError || !order) return { ok: false, error: 'order_not_found' };

  if (order.status === 'paid') return { ok: true, alreadyPaid: true };
  if (order.status !== 'pending') return { ok: false, error: `order_${order.status}` };

  // Never trust the browser or the webhook body: ask PortOne.
  const { ok, data: payment } = await getPayment(order.order_id);
  if (!ok) return { ok: false, error: 'payment_lookup_failed' };
  if (payment.status !== 'PAID') return { ok: false, error: 'not_paid' };
  if (Number(payment.amount?.total) !== Number(order.price_krw)) {
    console.error('marketplace: amount mismatch for order', order.order_id);
    return { ok: false, error: 'amount_mismatch' };
  }

  const { data: updated, error: updateError } = await db
    .from('marketplace_orders')
    .update({ status: 'paid', paid_at: new Date().toISOString(), portone_payment_id: order.order_id })
    .eq('id', order.id)
    .eq('status', 'pending')
    .select('*')
    .maybeSingle();
  if (updateError?.code === '23505') {
    // The buyer already owns this listing (two checkouts paid): refund this
    // second charge instead of leaving the money taken with no order.
    const { ok: cancelled } = await cancelPayment(order.order_id, 'Duplicate purchase');
    await db
      .from('marketplace_orders')
      .update({ status: cancelled ? 'refunded' : 'failed', refunded_at: cancelled ? new Date().toISOString() : null })
      .eq('id', order.id)
      .eq('status', 'pending');
    console.error('marketplace: duplicate purchase', order.order_id, cancelled ? 'refunded' : 'REFUND FAILED');
    return { ok: false, error: 'duplicate_purchase' };
  }
  if (updateError) {
    console.error('marketplace: activation update failed', updateError);
    return { ok: false, error: 'activation_failed' };
  }
  // Lost the race to the other path: it already activated (and sent emails).
  if (!updated) return { ok: true, alreadyPaid: true };

  const { data: listing } = await db
    .from('marketplace_listings')
    .select('id, title, doc_type, seller_teacher_id')
    .eq('id', updated.listing_id)
    .single();
  if (listing) {
    await Promise.all([sendBuyerReceipt(updated, listing), sendSellerSale(updated, listing)]);
  }
  return { ok: true };
}
