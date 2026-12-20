// The caller's paid purchases (내 구매).
import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';
import { requireUser, jsonError } from '@/lib/marketplaceAuth';
import { isRefundable } from '@/lib/marketplace';

export async function GET(request) {
  try {
    const auth = await requireUser(request);
    if (auth.response) return auth.response;

    const { data, error } = await getSupabaseAdmin()
      .from('marketplace_orders')
      .select('id, price_krw, status, paid_at, downloaded_at, payout_id, listing:marketplace_listings(title, slug, doc_type, subject)')
      .eq('buyer_id', auth.user.id)
      .in('status', ['paid', 'refunded'])
      .order('paid_at', { ascending: false });
    if (error) return jsonError('server_error', 500);

    return NextResponse.json({
      orders: (data || []).map((o) => ({
        id: o.id,
        price_krw: o.price_krw,
        status: o.status,
        paid_at: o.paid_at,
        downloaded: Boolean(o.downloaded_at),
        refundable: isRefundable(o),
        listing: o.listing,
      })),
    });
  } catch (err) {
    console.error('marketplace my-orders:', err);
    return jsonError('server_error', 500);
  }
}
