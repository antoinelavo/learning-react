// Buyer-only reading of a 합격 스토리. Returns the full text of a paid order.
// The first read stamps `downloaded_at` (same column as a PDF download), which
// ends refund eligibility.
import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';
import { requireUser, jsonError } from '@/lib/marketplaceAuth';
import { isStory } from '@/lib/marketplace';

export async function POST(request, { params }) {
  try {
    const { id } = await params;
    const auth = await requireUser(request);
    if (auth.response) return auth.response;

    const db = getSupabaseAdmin();
    const { data: order } = await db
      .from('marketplace_orders')
      .select('id, buyer_id, status, downloaded_at, listing:marketplace_listings(title, doc_type, story_body)')
      .eq('id', id)
      .maybeSingle();
    if (!order || order.buyer_id !== auth.user.id) return jsonError('not_found', 404);
    if (order.status !== 'paid') return jsonError('not_paid', 403);
    if (!isStory(order.listing?.doc_type) || !order.listing.story_body) return jsonError('not_a_story', 400);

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

    return NextResponse.json({ title: order.listing.title, body: order.listing.story_body });
  } catch (err) {
    console.error('marketplace story read:', err);
    return jsonError('server_error', 500);
  }
}
