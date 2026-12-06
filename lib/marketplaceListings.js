// lib/marketplaceListings.js
// Server-only validation of a seller's listing form, shared by the create
// (POST /api/marketplace/listings) and edit (PATCH .../[id]) routes. Never
// trust the browser: price, file ownership and preview URLs are all checked
// here.
import { headPrivateObject } from '@/lib/r2';
import {
  DOC_TYPES, LEVELS, SUBJECTS, MAX_PDF_BYTES, MAX_PREVIEWS, isValidPrice,
} from '@/lib/marketplace';

// Returns { error } or { values } (DB column names). `requireFile` is false
// for edits that keep the current PDF.
export async function validateListingInput(body, teacher, { requireFile }) {
  const title = String(body.title ?? '').trim();
  const description = String(body.description ?? '').trim();
  if (!title || title.length > 100) return { error: 'invalid_title' };
  if (!description || description.length > 3000) return { error: 'invalid_description' };
  if (!DOC_TYPES.some((t) => t.value === body.docType)) return { error: 'invalid_type' };
  if (!SUBJECTS.includes(body.subject)) return { error: 'invalid_subject' };

  const level = body.level ? String(body.level) : null;
  if (level !== null && !LEVELS.includes(level)) return { error: 'invalid_level' };

  const price = Number(body.priceKrw);
  if (!isValidPrice(price)) return { error: 'invalid_price' };

  const pageCount = Number(body.pageCount);
  if (!Number.isInteger(pageCount) || pageCount < 1 || pageCount > 2000) {
    return { error: 'invalid_page_count' };
  }

  if (body.declaration !== true) return { error: 'declaration_required' };

  const previews = Array.isArray(body.previewUrls) ? body.previewUrls : [];
  const prefix = `${process.env.NEXT_PUBLIC_R2_PUBLIC_URL}/marketplace/previews/${teacher.id}/`;
  if (
    previews.length === 0 ||
    previews.length > MAX_PREVIEWS ||
    !previews.every((u) => typeof u === 'string' && u.startsWith(prefix))
  ) {
    return { error: 'invalid_previews' };
  }

  const values = {
    title,
    description,
    doc_type: body.docType,
    subject: body.subject,
    level,
    price_krw: price,
    page_count: pageCount,
    preview_urls: previews,
    declaration_accepted_at: new Date().toISOString(),
  };

  if (body.fileKey || requireFile) {
    const fileKey = String(body.fileKey || '');
    if (!fileKey.startsWith(`pdf/${teacher.id}/`)) return { error: 'invalid_file' };
    const head = await headPrivateObject(fileKey);
    if (!head) return { error: 'file_missing' };
    if (head.size > MAX_PDF_BYTES) return { error: 'file_too_large' };
    values.file_key = fileKey;
    values.file_size_bytes = head.size;
  }
  return { values };
}
