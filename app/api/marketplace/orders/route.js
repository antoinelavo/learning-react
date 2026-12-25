// Creates a pending order for a listing and returns what the browser needs to
// open the PortOne payment window. The amount always comes from the listing
// row, never from the client.
import { randomUUID } from 'crypto';
import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';
import { requireUser, jsonError } from '@/lib/marketplaceAuth';
import { splitPrice } from '@/lib/marketplace';

export async function POST(request) {
  try {
    const auth = await requireUser(request);
    if (auth.response) return auth.response;
    const { user } = auth;

    // Buying stays closed until the marketplace is launched.
    if (process.env.MARKETPLACE_CHECKOUT !== 'on') return jsonError('checkout_closed', 403);

    const storeId = process.env.PORTONE_STORE_ID;
    const channelKey = process.env.PORTONE_CHANNEL_KEY;
    if (!storeId || !channelKey) return jsonError('payment_not_configured', 503);

    const body = await request.json().catch(() => ({}));
    const db = getSupabaseAdmin();

    // Inicis V2 (the PortOne card channel) requires the buyer's name.
    const { data: profile } = await db.from('users').select('username, email').eq('id', user.id).maybeSingle();
    const email = profile?.email || user.email || undefined;
    const fullName = profile?.username || (email ? email.split('@')[0] : '') || '구매자';
    const checkout = (listing, orderId) => ({
      orderId,
      orderName: listing.title.slice(0, 40),
      amount: listing.price_krw,
      storeId,
      channelKey,
      customer: { fullName, email },
    });

    // Public view = approved listing of a verified seller.
    const { data: listing } = await db
      .from('marketplace_listings_public')
      .select('id, title, price_krw, seller_teacher_id, seller_user_id')
      .eq('id', String(body.listingId || ''))
      .maybeSingle();
    if (!listing) return jsonError('listing_not_found', 404);
    if (listing.seller_user_id === user.id) return jsonError('own_listing');

    const { data: owned } = await db
      .from('marketplace_orders')
      .select('id')
      .eq('listing_id', listing.id)
      .eq('buyer_id', user.id)
      .eq('status', 'paid')
      .maybeSingle();
    if (owned) return jsonError('already_purchased');

    // Reuse a recent unpaid order (double click, second tab) so two tabs share
    // one paymentId and PortOne can only charge it once.
    const recent = new Date(Date.now() - 30 * 60 * 1000).toISOString();
    const { data: pending } = await db
      .from('marketplace_orders')
      .select('order_id')
      .eq('listing_id', listing.id)
      .eq('buyer_id', user.id)
      .eq('status', 'pending')
      .eq('price_krw', listing.price_krw)
      .gte('created_at', recent)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (pending) return NextResponse.json(checkout(listing, pending.order_id));

    const { platformFeeKrw, sellerEarningKrw } = splitPrice(listing.price_krw);
    // Short and unique; also used as the PortOne paymentId.
    const orderId = `mp-${randomUUID().replace(/-/g, '')}`;
    const { error } = await db.from('marketplace_orders').insert({
      order_id: orderId,
      listing_id: listing.id,
      buyer_id: user.id,
      seller_teacher_id: listing.seller_teacher_id,
      price_krw: listing.price_krw,
      platform_fee_krw: platformFeeKrw,
      seller_earning_krw: sellerEarningKrw,
      status: 'pending',
    });
    if (error) {
      console.error('marketplace order insert:', error);
      return jsonError('server_error', 500);
    }

    return NextResponse.json(checkout(listing, orderId));
  } catch (err) {
    console.error('marketplace orders POST:', err);
    return jsonError('server_error', 500);
  }
}
