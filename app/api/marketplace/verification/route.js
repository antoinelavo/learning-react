// Seller verification: the teacher submits an already-uploaded proof file
// (see upload-url, kind 'proof') together with an explicit consent.
import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';
import { requireSeller, jsonError } from '@/lib/marketplaceAuth';
import { headPrivateObject } from '@/lib/r2';
import { MAX_PROOF_BYTES } from '@/lib/marketplace';

export async function POST(request) {
  try {
    const auth = await requireSeller(request);
    if (auth.response) return auth.response;
    const { teacher, verification } = auth;

    const body = await request.json().catch(() => ({}));
    if (body.consent !== true) return jsonError('consent_required');
    if (verification?.status === 'approved') return jsonError('already_verified');
    if (verification?.status === 'pending') return jsonError('already_pending');

    const proofKey = String(body.proofKey || '');
    if (!proofKey.startsWith(`proof/${teacher.id}/`)) return jsonError('invalid_key');
    const head = await headPrivateObject(proofKey);
    if (!head) return jsonError('file_missing');
    if (head.size > MAX_PROOF_BYTES) return jsonError('file_too_large');

    const row = {
      teacher_id: teacher.id,
      proof_key: proofKey,
      status: 'pending',
      reject_reason: null,
      reviewed_at: null,
      consented_at: new Date().toISOString(),
    };
    const { error } = await getSupabaseAdmin()
      .from('seller_verifications')
      .upsert(row, { onConflict: 'teacher_id' });
    if (error) {
      console.error('marketplace verification upsert:', error);
      return jsonError('server_error', 500);
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('marketplace verification:', err);
    return jsonError('server_error', 500);
  }
}
