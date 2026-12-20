// A logged-in user reports a listing (copyright, IB material, ...).
import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';
import { requireUser, jsonError } from '@/lib/marketplaceAuth';
import { REPORT_REASONS } from '@/lib/marketplace';

export async function POST(request) {
  try {
    const auth = await requireUser(request);
    if (auth.response) return auth.response;

    const body = await request.json().catch(() => ({}));
    if (!REPORT_REASONS.some((r) => r.value === body.reason)) return jsonError('invalid_reason');
    const detail = String(body.detail ?? '').trim().slice(0, 1000) || null;

    const db = getSupabaseAdmin();
    const listingId = String(body.listingId || '');
    if (!/^[0-9a-f-]{36}$/i.test(listingId)) return jsonError('listing_not_found', 404);
    const { data: listing } = await db.from('marketplace_listings').select('id').eq('id', listingId).maybeSingle();
    if (!listing) return jsonError('listing_not_found', 404);

    const { error } = await db.from('marketplace_reports').insert({
      listing_id: listingId,
      reporter_id: auth.user.id,
      reason: body.reason,
      detail,
    });
    if (error?.code === '23505') return jsonError('already_reported');
    if (error) {
      console.error('marketplace report insert:', error);
      return jsonError('server_error', 500);
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('marketplace reports POST:', err);
    return jsonError('server_error', 500);
  }
}
