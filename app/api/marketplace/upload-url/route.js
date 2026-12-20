// Signed upload links for private files (browser PUTs straight to R2).
//   kind 'proof': seller verification document (approved teacher).
//   kind 'pdf':   a listing's PDF (verified seller).
import { randomUUID } from 'crypto';
import { NextResponse } from 'next/server';
import { requireSeller, jsonError } from '@/lib/marketplaceAuth';
import { signPrivateUpload } from '@/lib/r2';
import { MAX_PDF_BYTES, MAX_PROOF_BYTES, PROOF_TYPES } from '@/lib/marketplace';

const EXT = { 'application/pdf': 'pdf', 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };

export async function POST(request) {
  try {
    const body = await request.json().catch(() => ({}));
    const { kind, contentType } = body;
    const size = Number(body.size);

    if (kind !== 'proof' && kind !== 'pdf') return jsonError('invalid_kind');
    if (!Number.isInteger(size) || size <= 0) return jsonError('invalid_size');

    const auth = await requireSeller(request, { requireVerified: kind === 'pdf' });
    if (auth.response) return auth.response;

    if (kind === 'pdf') {
      if (contentType !== 'application/pdf') return jsonError('pdf_only');
      if (size > MAX_PDF_BYTES) return jsonError('file_too_large');
    } else {
      if (!PROOF_TYPES.includes(contentType)) return jsonError('invalid_type');
      if (size > MAX_PROOF_BYTES) return jsonError('file_too_large');
    }

    const key = `${kind}/${auth.teacher.id}/${randomUUID()}.${EXT[contentType]}`;
    const url = await signPrivateUpload({ key, contentType, contentLength: size });
    return NextResponse.json({ url, key });
  } catch (err) {
    console.error('marketplace upload-url:', err);
    return jsonError('server_error', 500);
  }
}
