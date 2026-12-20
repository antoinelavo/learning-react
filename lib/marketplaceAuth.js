// lib/marketplaceAuth.js
// Server-only auth helpers for the marketplace API routes. There is no
// server-side session, so every route verifies the Bearer token sent by
// lib/authFetch.js (see CLAUDE.md).
import { NextResponse } from 'next/server';
import { getSupabaseAdmin, getUserFromRequest, getAdminFromRequest } from '@/lib/supabaseAdmin';

export function jsonError(error, status = 400, extra = {}) {
  return NextResponse.json({ error, ...extra }, { status });
}

// The caller's approved teacher row (test or real), or null.
export async function getApprovedTeacher(user) {
  const { data } = await getSupabaseAdmin()
    .from('teachers')
    .select('id, name, user_id, status, is_test')
    .eq('user_id', user.id)
    .maybeSingle();
  if (!data || data.status !== 'approved') return null;
  return data;
}

// Beta gate. MARKETPLACE_SELLER_MODE decides who may sell:
//   unset or 'test_only' (default): only teachers with is_test = true, so the
//                                   marketplace can be tried safely before launch.
//   'all':                          every approved non-test teacher.
export function sellerAllowed(teacher) {
  return process.env.MARKETPLACE_SELLER_MODE === 'all' ? !teacher.is_test : teacher.is_test === true;
}

// Resolves a seller. { user, teacher, verification } on success, otherwise
// { response } to return as-is. With requireVerified the seller's proof must
// be approved (needed to create or edit listings).
export async function requireSeller(request, { requireVerified = false } = {}) {
  const user = await getUserFromRequest(request);
  if (!user) return { response: jsonError('unauthorized', 401) };

  const teacher = await getApprovedTeacher(user);
  if (!teacher) return { response: jsonError('not_approved_teacher', 403) };
  if (!sellerAllowed(teacher)) return { response: jsonError('not_available', 403) };

  const { data: verification } = await getSupabaseAdmin()
    .from('seller_verifications')
    .select('id, status, reject_reason, created_at, reviewed_at')
    .eq('teacher_id', teacher.id)
    .maybeSingle();

  if (requireVerified && verification?.status !== 'approved') {
    return { response: jsonError('not_verified', 403) };
  }
  return { user, teacher, verification };
}

export async function requireAdmin(request) {
  const user = await getAdminFromRequest(request);
  if (!user) return { response: jsonError('forbidden', 403) };
  return { user };
}

export async function requireUser(request) {
  const user = await getUserFromRequest(request);
  if (!user) return { response: jsonError('unauthorized', 401) };
  return { user };
}
