// Everything the seller tab needs in one call: eligibility, verification
// status, own listings and sales numbers.
import { NextResponse } from 'next/server';
import { getSupabaseAdmin, getUserFromRequest } from '@/lib/supabaseAdmin';
import { getApprovedTeacher, sellerAllowed, requireSeller, jsonError } from '@/lib/marketplaceAuth';

export async function GET(request) {
  try {
    const user = await getUserFromRequest(request);
    if (!user) return jsonError('unauthorized', 401);
    // Not an approved teacher: tell the UI instead of failing.
    const teacher = await getApprovedTeacher(user);
    if (!teacher) return NextResponse.json({ eligible: false, reason: 'not_approved' });
    // Beta: selling is closed to this account for now.
    if (!sellerAllowed(teacher)) return NextResponse.json({ eligible: false, reason: 'beta' });

    const auth = await requireSeller(request);
    if (auth.response) return auth.response;
    const db = getSupabaseAdmin();

    const [{ data: listings }, { data: orders }, { data: payouts }] = await Promise.all([
      db.from('marketplace_listings')
        .select('id, slug, title, description, doc_type, subject, level, price_krw, page_count, preview_urls, status, reject_reason, created_at, story_university, story_major, story_curriculum, story_score, story_year, story_body')
        .eq('seller_teacher_id', auth.teacher.id)
        .order('created_at', { ascending: false }),
      db.from('marketplace_orders')
        .select('seller_earning_krw, payout_id')
        .eq('seller_teacher_id', auth.teacher.id)
        .eq('status', 'paid'),
      db.from('marketplace_payouts')
        .select('id, period_month, seller_earning_krw, paid_at')
        .eq('teacher_id', auth.teacher.id)
        .order('period_month', { ascending: false }),
    ]);

    const sales = (orders || []).length;
    const earned = (orders || []).reduce((sum, o) => sum + o.seller_earning_krw, 0);
    const unpaid = (orders || []).filter((o) => !o.payout_id).reduce((sum, o) => sum + o.seller_earning_krw, 0);

    return NextResponse.json({
      eligible: true,
      verification: auth.verification
        ? { status: auth.verification.status, reject_reason: auth.verification.reject_reason }
        : null,
      listings: listings || [],
      sales: { count: sales, earnedKrw: earned, unpaidKrw: unpaid },
      payouts: payouts || [],
    });
  } catch (err) {
    console.error('marketplace seller GET:', err);
    return jsonError('server_error', 500);
  }
}
