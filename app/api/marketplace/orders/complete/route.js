// Called by the browser after the PortOne window closes. PortOne is asked
// for the real payment status; the order flips to `paid` at most once (the
// webhook calls the same function).
import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';
import { requireUser, jsonError } from '@/lib/marketplaceAuth';
import { activateMarketplaceOrder } from '@/lib/marketplaceOrders';

export async function POST(request) {
  try {
    const auth = await requireUser(request);
    if (auth.response) return auth.response;

    const body = await request.json().catch(() => ({}));
    const orderId = String(body.orderId || '');
    const db = getSupabaseAdmin();

    const { data: order } = await db
      .from('marketplace_orders')
      .select('buyer_id')
      .eq('order_id', orderId)
      .maybeSingle();
    if (!order || order.buyer_id !== auth.user.id) return jsonError('order_not_found', 404);

    const result = await activateMarketplaceOrder({ db, orderId });
    if (!result.ok) return jsonError(result.error || 'activation_failed', 400);
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('marketplace orders complete:', err);
    return jsonError('server_error', 500);
  }
}
