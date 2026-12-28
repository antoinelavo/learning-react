// Admin full refund. Card and transfer money goes back through PortOne; a
// manual deposit is sent back by the admin first and only recorded here. Either
// way the order's access is removed.
//   POST { orderId, override? }  override: refund although outside the terms
import { NextResponse } from 'next/server';
import { getAdminFromRequest, getSupabaseAdmin } from '@/lib/supabaseAdmin';
import { getPayment, cancelPayment } from '@/lib/portone';
import { revealTimes, revealsSince } from '@/lib/adminSales';
import { refundCheck } from '@/lib/refundRules';

const fail = (error, status = 400, extra) => NextResponse.json({ error, ...extra }, { status });
const REASON = '관리자 환불';

export async function POST(request) {
  try {
    const admin = await getAdminFromRequest(request);
    if (!admin) return fail('unauthorized', 401);

    const { orderId, override } = await request.json().catch(() => ({}));
    const db = getSupabaseAdmin();
    const { data: order, error } = await db
      .from('orders')
      .select('*')
      .eq('order_id', String(orderId || ''))
      .maybeSingle();
    if (error) throw error;
    if (!order) return fail('order_not_found', 404);
    if (order.product === 'marketplace') return fail('use_marketplace_refunds');
    if (order.status !== 'paid') return fail('not_paid', 409);

    const times = await revealTimes(db, [order]);
    const check = refundCheck({
      product: order.product,
      paidAt: order.paid_at,
      revealsSincePaid: revealsSince(times, order),
    });
    if (!check.withinTerms && override !== true) return fail('outside_terms', 409, { reasons: check.reasons });

    if (order.method !== 'manual_bank') {
      const lookup = await getPayment(order.order_id);
      if (!lookup.ok) {
        // Old records from before PortOne have nothing to cancel there.
        if (!(order.source !== 'site' && lookup.data?.type === 'PAYMENT_NOT_FOUND')) {
          return fail('pg_lookup_failed', 502);
        }
      } else if (lookup.data.status !== 'CANCELLED') {
        const cancel = await cancelPayment(order.order_id, REASON);
        if (!cancel.ok || cancel.data?.cancellation?.status === 'FAILED') {
          console.error('admin refund: cancel failed', order.order_id, cancel.data);
          return fail('cancel_failed', 502);
        }
        // Not final yet: the webhook records it when PortOne finishes.
        if (cancel.data?.cancellation?.status === 'REQUESTED') {
          return NextResponse.json({ ok: true, pending: true });
        }
      }
    }

    const { error: rpcError } = await db.rpc('record_refund', {
      p_order_id: order.order_id,
      p_total: order.amount,
      p_reason: check.withinTerms ? REASON : `${REASON} (규정 외: ${check.reasons.join(', ')})`,
      p_actor: admin.id,
    });
    if (rpcError) throw rpcError;
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('admin sales refund:', err);
    return fail('server_error', 500);
  }
}
