// Create a listing (verified seller). It starts as `pending` and is public
// only after an admin approves it.
import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';
import { requireSeller, jsonError } from '@/lib/marketplaceAuth';
import { validateListingInput } from '@/lib/marketplaceListings';
import { makeSlug } from '@/lib/marketplace';

export async function POST(request) {
  try {
    const auth = await requireSeller(request, { requireVerified: true });
    if (auth.response) return auth.response;

    const body = await request.json().catch(() => ({}));
    const { error, values } = await validateListingInput(body, auth.teacher, { requireFile: true });
    if (error) return jsonError(error);

    const db = getSupabaseAdmin();
    for (let attempt = 0; attempt < 3; attempt++) {
      const { data, error: insertError } = await db
        .from('marketplace_listings')
        .insert({
          ...values,
          slug: makeSlug(values.title),
          seller_teacher_id: auth.teacher.id,
          status: 'pending',
        })
        .select('id, slug')
        .single();
      if (!insertError) return NextResponse.json({ ok: true, id: data.id, slug: data.slug });
      if (insertError.code !== '23505') {
        console.error('marketplace listing insert:', insertError);
        return jsonError('server_error', 500);
      }
    }
    return jsonError('server_error', 500);
  } catch (err) {
    console.error('marketplace listings POST:', err);
    return jsonError('server_error', 500);
  }
}
