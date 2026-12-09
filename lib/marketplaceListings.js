// lib/marketplaceListings.js
// Server-only validation of a seller's listing form, shared by the create
// (POST /api/marketplace/listings) and edit (PATCH .../[id]) routes. Never
// trust the browser: price, file ownership and preview URLs are all checked
// here.
import { headPrivateObject } from '@/lib/r2';
import {
  DOC_TYPES, LEVELS, SUBJECTS, MAX_PDF_BYTES, MAX_PREVIEWS, isValidPrice, isStory,
  STORY_CURRICULA, STORY_TEASER_MAX, STORY_BODY_MIN, STORY_BODY_MAX, STORY_FIELD_MAX, STORY_YEAR_MIN,
} from '@/lib/marketplace';

// 합격 스토리: text fields instead of a PDF. The teaser goes in `description`.
function validateStoryInput(body, { title, description, price }) {
  if (description.length > STORY_TEASER_MAX) return { error: 'invalid_description' };

  const text = (v) => String(v ?? '').trim();
  const university = text(body.storyUniversity);
  const major = text(body.storyMajor);
  const score = text(body.storyScore);
  for (const v of [university, major, score]) {
    if (!v || v.length > STORY_FIELD_MAX) return { error: 'invalid_story_fields' };
  }
  const curriculum = String(body.storyCurriculum ?? '');
  if (!STORY_CURRICULA.includes(curriculum)) return { error: 'invalid_story_fields' };
  const year = Number(body.storyYear);
  const maxYear = new Date().getFullYear() + 1;
  if (!Number.isInteger(year) || year < STORY_YEAR_MIN || year > maxYear) {
    return { error: 'invalid_story_fields' };
  }

  const storyBody = text(body.storyBody);
  if (storyBody.length < STORY_BODY_MIN || storyBody.length > STORY_BODY_MAX) {
    return { error: 'invalid_story_body' };
  }
  if (body.declaration !== true) return { error: 'declaration_required' };

  return {
    values: {
      title,
      description,
      doc_type: 'story',
      subject: null,
      level: null,
      price_krw: price,
      page_count: null,
      file_key: null,
      file_size_bytes: null,
      preview_urls: [],
      story_university: university,
      story_major: major,
      story_curriculum: curriculum,
      story_score: score,
      story_year: year,
      story_body: storyBody,
      declaration_accepted_at: new Date().toISOString(),
    },
  };
}

// Returns { error } or { values } (DB column names). `requireFile` is false
// for edits that keep the current PDF.
export async function validateListingInput(body, teacher, { requireFile }) {
  const title = String(body.title ?? '').trim();
  const description = String(body.description ?? '').trim();
  if (!title || title.length > 100) return { error: 'invalid_title' };
  if (!description || description.length > 3000) return { error: 'invalid_description' };
  if (!DOC_TYPES.some((t) => t.value === body.docType)) return { error: 'invalid_type' };

  const price = Number(body.priceKrw);
  if (!isValidPrice(price)) return { error: 'invalid_price' };
  if (isStory(body.docType)) return validateStoryInput(body, { title, description, price });

  if (!SUBJECTS.includes(body.subject)) return { error: 'invalid_subject' };

  const level = body.level ? String(body.level) : null;
  if (level !== null && !LEVELS.includes(level)) return { error: 'invalid_level' };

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
    // A PDF listing never carries story data.
    story_university: null,
    story_major: null,
    story_curriculum: null,
    story_score: null,
    story_year: null,
    story_body: null,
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
