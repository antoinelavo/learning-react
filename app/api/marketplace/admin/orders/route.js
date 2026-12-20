// Admin order list and refunds. A refund is allowed within 7 days of payment
// and only if the buyer has not downloaded the file (isRefundable).
import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';
import { requireAdmin, jsonError } from '@/lib/marketplaceAuth';
import { cancelPayment } from '@/lib/portone';
import { activateMarketplaceOrder } from '@/lib/marketplaceOrders';
import { isRefundable } from '@/lib/marketplace';

export async function GET(request) {
  try {
    const auth = await requireAdmin(request);
    if (auth.response) return auth.response;

    const { data, error } = await getSupabaseAdmin()
      .from('marketplace_orders')
      .select('id, order_id, price_krw, status, paid_at, downloaded_at, refunded_at, payout_id, created_at, buyer:users(email), listing:marketplace_listings(title)')
      .in('status', ['pending', 'paid', 'refunded'])
      .order('created_at', { ascending: false })
      .limit(200);
    if (error) return jsonError('server_error', 500);

    return NextResponse.json({
      orders: (data || []).map((o) => ({ ...o, refundable: isRefundable(o) })),
    });
  } catch (err) {
    console.error('marketplace admin orders GET:', err);
    return jsonError('server_error', 500);
  }
}

export async function POST(request) {
  try {
    const auth = await requireAdmin(request);
    if (auth.response) return auth.response;

    const body = await request.json().catch(() => ({}));
    const db = getSupabaseAdmin();
    const { data: order } = await db
      .from('marketplace_orders')
      .select('*')
      .eq('id', String(body.orderId || ''))
      .maybeSingle();
    if (!order) return jsonError('not_found', 404);

    // Re-check a pending order with PortOne (paid but never activated).
    if (body.action === 'sync') {
      const result = await activateMarketplaceOrder({ db, orderId: order.order_id });
      return result.ok ? NextResponse.json({ ok: true }) : jsonError(result.error || 'activation_failed');
    }

    if (!isRefundable(order)) return jsonError('not_refundable');

    // Claim the order first: this blocks a concurrent download or payout.
    const { data: claimed } = await db
      .from('marketplace_orders')
      .update({ status: 'refunded', refunded_at: new Date().toISOString() })
      .eq('id', order.id)
      .eq('status', 'paid')
      .is('downloaded_at', null)
      .is('payout_id', null)
      .select('id')
      .maybeSingle();
    if (!claimed) return jsonError('not_refundable');

    const { ok, data } = await cancelPayment(order.order_id, 'Marketplace refund (admin)');
    if (!ok) {
      console.error('marketplace refund: PortOne cancel failed', data);
      await db
        .from('marketplace_orders')
        .update({ status: 'paid', refunded_at: null })
        .eq('id', order.id)
        .eq('status', 'refunded');
      return jsonError('cancel_failed', 502);
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('marketplace admin orders POST:', err);
    return jsonError('server_error', 500);
  }
}
