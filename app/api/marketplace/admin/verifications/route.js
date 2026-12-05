// Admin review of seller proof documents. The proof is only ever reachable
// here, through a 5-minute signed link generated for an admin.
import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';
import { requireAdmin, jsonError } from '@/lib/marketplaceAuth';
import { signPrivateDownload } from '@/lib/r2';
import { sendVerificationDecision } from '@/lib/email/marketplaceEmails';

export async function GET(request) {
  try {
    const auth = await requireAdmin(request);
    if (auth.response) return auth.response;

    const { data, error } = await getSupabaseAdmin()
      .from('seller_verifications')
      .select('id, teacher_id, proof_key, status, reject_reason, created_at, reviewed_at, teacher:teachers(name, school)')
      .order('created_at', { ascending: false })
      .limit(200);
    if (error) return jsonError('server_error', 500);

    const verifications = await Promise.all(
      (data || []).map(async ({ proof_key, ...v }) => ({
        ...v,
        proofUrl: await signPrivateDownload({ key: proof_key, expiresIn: 300 }),
      }))
    );
    return NextResponse.json({ verifications });
  } catch (err) {
    console.error('marketplace admin verifications GET:', err);
    return jsonError('server_error', 500);
  }
}

export async function PATCH(request) {
  try {
    const auth = await requireAdmin(request);
    if (auth.response) return auth.response;

    const body = await request.json().catch(() => ({}));
    const status = body.action === 'approve' ? 'approved' : body.action === 'reject' ? 'rejected' : null;
    if (!status) return jsonError('invalid_action');
    const reason = String(body.reason ?? '').trim().slice(0, 500) || null;
    if (status === 'rejected' && !reason) return jsonError('reason_required');

    const { data: row, error } = await getSupabaseAdmin()
      .from('seller_verifications')
      .update({
        status,
        reject_reason: status === 'rejected' ? reason : null,
        reviewed_at: new Date().toISOString(),
      })
      .eq('id', String(body.id || ''))
      .select('teacher_id')
      .maybeSingle();
    if (error || !row) return jsonError('not_found', 404);

    await sendVerificationDecision(row.teacher_id, status, reason);
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('marketplace admin verifications PATCH:', err);
    return jsonError('server_error', 500);
  }
}
