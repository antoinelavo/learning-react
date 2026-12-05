// Uploads one preview image (already shrunk in the browser) to the public
// bucket. Approved teachers only.
import { randomUUID } from 'crypto';
import { NextResponse } from 'next/server';
import { requireSeller, jsonError } from '@/lib/marketplaceAuth';
import { putPublicObject } from '@/lib/r2';

const TYPES = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
const MAX_BYTES = 3 * 1024 * 1024;

export async function POST(request) {
  try {
    const auth = await requireSeller(request, { requireVerified: true });
    if (auth.response) return auth.response;

    const formData = await request.formData();
    const file = formData.get('file');
    if (!file || typeof file === 'string') return jsonError('no_file');
    if (!TYPES[file.type]) return jsonError('invalid_type');
    if (file.size > MAX_BYTES) return jsonError('file_too_large');

    const key = `marketplace/previews/${auth.teacher.id}/${randomUUID()}.${TYPES[file.type]}`;
    const url = await putPublicObject({
      key,
      body: Buffer.from(await file.arrayBuffer()),
      contentType: file.type,
    });
    return NextResponse.json({ url });
  } catch (err) {
    console.error('marketplace preview upload:', err);
    return jsonError('server_error', 500);
  }
}
