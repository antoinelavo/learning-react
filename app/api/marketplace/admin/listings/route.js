// Admin listing review. GET lists listings; PATCH approves, rejects or
// unpublishes one and emails the seller (an email failure never undoes it).
import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';
import { requireAdmin, jsonError } from '@/lib/marketplaceAuth';
import { signPrivateDownload } from '@/lib/r2';
import { sendListingDecision } from '@/lib/email/marketplaceEmails';

export async function GET(request) {
  try {
    const auth = await requireAdmin(request);
    if (auth.response) return auth.response;

    const status = new URL(request.url).searchParams.get('status');
    let query = getSupabaseAdmin()
      .from('marketplace_listings')
      .select('id, slug, title, description, doc_type, subject, level, price_krw, page_count, file_key, preview_urls, status, reject_reason, created_at, story_university, story_major, story_curriculum, story_score, story_year, story_body, seller:teachers(id, name)')
      .order('created_at', { ascending: false })
      .limit(200);
    if (status) query = query.eq('status', status);
    const { data, error } = await query;
    if (error) return jsonError('server_error', 500);

    // Admin can open the PDF to review it (5-minute link, inline).
    const listings = await Promise.all(
      (data || []).map(async ({ file_key, ...l }) => ({
        ...l,
        pdfUrl: file_key ? await signPrivateDownload({ key: file_key, expiresIn: 300 }) : null,
      }))
    );
    return NextResponse.json({ listings });
  } catch (err) {
    console.error('marketplace admin listings GET:', err);
    return jsonError('server_error', 500);
  }
}

const NEXT_STATUS = { approve: 'approved', reject: 'rejected', unpublish: 'unpublished' };
// Which current statuses may move to each new one.
const ALLOWED_FROM = {
  approved: ['pending', 'unpublished'],
  rejected: ['pending'],
  unpublished: ['approved'],
};

export async function PATCH(request) {
  try {
    const auth = await requireAdmin(request);
    if (auth.response) return auth.response;

    const body = await request.json().catch(() => ({}));
    const status = NEXT_STATUS[body.action];
    if (!status) return jsonError('invalid_action');
    const reason = String(body.reason ?? '').trim().slice(0, 500) || null;
    if (status === 'rejected' && !reason) return jsonError('reason_required');

    const db = getSupabaseAdmin();
    const { data: listing, error } = await db
      .from('marketplace_listings')
      .update({
        status,
        reject_reason: status === 'rejected' ? reason : null,
        approved_at: status === 'approved' ? new Date().toISOString() : null,
        updated_at: new Date().toISOString(),
      })
      .eq('id', String(body.id || ''))
      .in('status', ALLOWED_FROM[status])
      .select('id, title, seller_teacher_id')
      .maybeSingle();
    if (error || !listing) return jsonError('invalid_transition', 409);

    await sendListingDecision(listing, status, reason);
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('marketplace admin listings PATCH:', err);
    return jsonError('server_error', 500);
  }
}
