// lib/marketplace.js
// Shared constants and pure helpers for the IB resources marketplace
// (pages, API routes and emails). No Node or Supabase imports, so client
// components can use it too.

export const DOC_TYPES = [
  { value: 'ia', label: 'IA' },
  { value: 'ee', label: 'EE' },
  { value: 'tok', label: 'TOK' },
  { value: 'guide', label: '학습 가이드' },
  { value: 'notes', label: '노트' },
  { value: 'questions', label: '문제집' },
  { value: 'story', label: '합격 스토리' },
];

// 합격 스토리 (admissions story): text delivered on the site, not a PDF.
export const STORY_TYPE = 'story';
export const STORY_CURRICULA = ['IB', 'SAT', 'IB+SAT'];
export const STORY_TEASER_MAX = 300;
export const STORY_BODY_MIN = 500;
export const STORY_BODY_MAX = 10000;
export const STORY_FIELD_MAX = 60;
export const STORY_YEAR_MIN = 1990;

export function isStory(docType) {
  return docType === STORY_TYPE;
}

export const LEVELS = ['SL', 'HL'];

export const SUBJECTS = [
  'Math AA', 'Math AI', 'Physics', 'Chemistry', 'Biology', 'Economics',
  'Business Management', 'Psychology', 'Computer Science', 'English A',
  'English B', 'Korean A', 'History', 'Geography', 'ESS',
  'Digital Society', 'Visual Arts', 'TOK', 'Extended Essay', 'Other',
];

export const MIN_PRICE_KRW = 3000;
export const MAX_PRICE_KRW = 100000;
export const MAX_PDF_BYTES = 50 * 1024 * 1024;
export const MAX_PROOF_BYTES = 10 * 1024 * 1024;
export const PROOF_TYPES = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'];
export const MAX_PREVIEWS = 2;

// The platform keeps 30%; the seller gets the rest.
export const PLATFORM_FEE_PERCENT = 30;
// A buyer can get a refund within this many days, only if not downloaded
// (for a story: not yet opened; both set `downloaded_at`).
export const REFUND_WINDOW_DAYS = 7;

export const REPORT_REASONS = [
  { value: 'copyright', label: '저작권 침해' },
  { value: 'ib_material', label: 'IB 공식 자료 포함' },
  { value: 'low_quality', label: '품질 문제' },
  { value: 'false_info', label: '허위 정보' },
  { value: 'other', label: '기타' },
];

export const LISTING_STATUS_LABELS = {
  pending: '심사 중',
  approved: '판매 중',
  rejected: '반려됨',
  unpublished: '판매 중지',
};

export function docTypeLabel(value) {
  return DOC_TYPES.find((t) => t.value === value)?.label ?? value;
}

export function formatKrw(n) {
  return `${Number(n).toLocaleString('ko-KR')}원`;
}

export function isValidPrice(price) {
  return Number.isInteger(price) && price >= MIN_PRICE_KRW && price <= MAX_PRICE_KRW;
}

// Fee in whole won; the seller earning is the remainder so the two always add up.
export function splitPrice(priceKrw) {
  const fee = Math.round((priceKrw * PLATFORM_FEE_PERCENT) / 100);
  return { platformFeeKrw: fee, sellerEarningKrw: priceKrw - fee };
}

// True while an order can still be refunded (not downloaded, inside the window).
export function isRefundable(order, now = new Date()) {
  if (!order || order.status !== 'paid' || order.downloaded_at || order.payout_id) return false;
  const paid = new Date(order.paid_at).getTime();
  return now.getTime() - paid <= REFUND_WINDOW_DAYS * 24 * 60 * 60 * 1000;
}

// Time after which an order's earnings count toward a payout.
export function payoutEligibleBefore(now = new Date()) {
  return new Date(now.getTime() - REFUND_WINDOW_DAYS * 24 * 60 * 60 * 1000);
}

// URL-safe slug for a listing: a readable prefix plus a random suffix.
export function makeSlug(title) {
  const base = String(title || '')
    .toLowerCase()
    .replace(/[^a-z0-9가-힣]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  const suffix = Math.random().toString(36).slice(2, 8);
  return base ? `${base}-${suffix}` : suffix;
}

// First day of the KST month containing `date`, as YYYY-MM-01.
export function kstMonthStart(date) {
  const kst = new Date(new Date(date).getTime() + 9 * 60 * 60 * 1000);
  const y = kst.getUTCFullYear();
  const m = String(kst.getUTCMonth() + 1).padStart(2, '0');
  return `${y}-${m}-01`;
}
