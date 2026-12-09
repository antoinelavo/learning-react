// Buyer-only download. Returns a 60-second signed link. The first download
// stamps `downloaded_at`, which ends refund eligibility.
import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';
import { requireUser, jsonError } from '@/lib/marketplaceAuth';
import { signPrivateDownload } from '@/lib/r2';

export async function POST(request, { params }) {
  try {
    const { id } = await params;
    const auth = await requireUser(request);
    if (auth.response) return auth.response;

    const db = getSupabaseAdmin();
    const { data: order } = await db
      .from('marketplace_orders')
      .select('id, buyer_id, status, downloaded_at, listing:marketplace_listings(title, file_key)')
      .eq('id', id)
      .maybeSingle();
    if (!order || order.buyer_id !== auth.user.id) return jsonError('not_found', 404);
    if (order.status !== 'paid') return jsonError('not_paid', 403);
    // A 합격 스토리 has no file: it is read through /story instead.
    if (!order.listing?.file_key) return jsonError('not_a_file', 400);

    const url = await signPrivateDownload({
      key: order.listing.file_key,
      filename: `${order.listing.title}.pdf`,
    });

    if (!order.downloaded_at) {
      // Only counts if the order is still paid (a refund may have just won).
      const { data: stamped } = await db
        .from('marketplace_orders')
        .update({ downloaded_at: new Date().toISOString() })
        .eq('id', order.id)
        .eq('status', 'paid')
        .is('downloaded_at', null)
        .select('id')
        .maybeSingle();
      if (!stamped) {
        const { data: fresh } = await db.from('marketplace_orders').select('status').eq('id', order.id).single();
        if (fresh?.status !== 'paid') return jsonError('not_paid', 403);
      }
    }

    return NextResponse.json({ url });
  } catch (err) {
    console.error('marketplace download:', err);
    return jsonError('server_error', 500);
  }
}
