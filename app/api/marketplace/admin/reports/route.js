// Admin report queue. `unpublish` also stops selling the reported listing.
import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';
import { requireAdmin, jsonError } from '@/lib/marketplaceAuth';
import { sendListingDecision } from '@/lib/email/marketplaceEmails';

export async function GET(request) {
  try {
    const auth = await requireAdmin(request);
    if (auth.response) return auth.response;

    const { data, error } = await getSupabaseAdmin()
      .from('marketplace_reports')
      .select('id, reason, detail, status, created_at, listing:marketplace_listings(id, title, slug, status)')
      .order('created_at', { ascending: false })
      .limit(200);
    if (error) return jsonError('server_error', 500);
    return NextResponse.json({ reports: data || [] });
  } catch (err) {
    console.error('marketplace admin reports GET:', err);
    return jsonError('server_error', 500);
  }
}

export async function PATCH(request) {
  try {
    const auth = await requireAdmin(request);
    if (auth.response) return auth.response;

    const body = await request.json().catch(() => ({}));
    if (!['dismiss', 'resolve', 'unpublish'].includes(body.action)) return jsonError('invalid_action');

    const db = getSupabaseAdmin();
    const { data: report } = await db
      .from('marketplace_reports')
      .select('id, listing_id')
      .eq('id', String(body.id || ''))
      .maybeSingle();
    if (!report) return jsonError('not_found', 404);

    if (body.action === 'unpublish') {
      const { data: listing } = await db
        .from('marketplace_listings')
        .update({ status: 'unpublished', updated_at: new Date().toISOString() })
        .eq('id', report.listing_id)
        .eq('status', 'approved')
        .select('id, title, seller_teacher_id')
        .maybeSingle();
      if (listing) await sendListingDecision(listing, 'unpublished', '신고 접수에 따른 조치');
    }

    const { error } = await db
      .from('marketplace_reports')
      .update({
        status: body.action === 'dismiss' ? 'dismissed' : 'resolved',
        resolved_by: auth.user.id,
        resolved_at: new Date().toISOString(),
      })
      .eq('id', report.id);
    if (error) return jsonError('server_error', 500);
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('marketplace admin reports PATCH:', err);
    return jsonError('server_error', 500);
  }
}
