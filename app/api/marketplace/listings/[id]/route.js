// Edit or stop selling one of the caller's own listings.
//   { action: 'unpublish' }  stops selling an approved listing.
//   anything else            replaces the fields; the listing goes back to
//                            `pending` so an admin reviews the change.
import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';
import { requireSeller, jsonError } from '@/lib/marketplaceAuth';
import { validateListingInput } from '@/lib/marketplaceListings';

export async function PATCH(request, { params }) {
  try {
    const { id } = await params;
    const auth = await requireSeller(request, { requireVerified: true });
    if (auth.response) return auth.response;

    const db = getSupabaseAdmin();
    const { data: listing } = await db
      .from('marketplace_listings')
      .select('id, status, seller_teacher_id')
      .eq('id', id)
      .maybeSingle();
    if (!listing || listing.seller_teacher_id !== auth.teacher.id) return jsonError('not_found', 404);

    const body = await request.json().catch(() => ({}));

    if (body.action === 'unpublish') {
      if (listing.status !== 'approved') return jsonError('not_approved');
      const { error } = await db
        .from('marketplace_listings')
        .update({ status: 'unpublished', updated_at: new Date().toISOString() })
        .eq('id', id);
      if (error) return jsonError('server_error', 500);
      return NextResponse.json({ ok: true });
    }

    const { error, values } = await validateListingInput(body, auth.teacher, { requireFile: false });
    if (error) return jsonError(error);

    const { error: updateError } = await db
      .from('marketplace_listings')
      .update({
        ...values,
        status: 'pending',
        reject_reason: null,
        approved_at: null,
        updated_at: new Date().toISOString(),
      })
      .eq('id', id);
    if (updateError) {
      console.error('marketplace listing update:', updateError);
      return jsonError('server_error', 500);
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('marketplace listings PATCH:', err);
    return jsonError('server_error', 500);
  }
}
