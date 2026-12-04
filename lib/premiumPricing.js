// lib/premiumPricing.js
// Single source of truth for premium listing prices (KRW). Used by the
// checkout UI and re-checked server-side before a payment activates
// anything, so a tampered payment_request amount can never be paid.
export function premiumTotal(subjectCount, durationMonths) {
  if (!subjectCount || !durationMonths) return 0;

  let base;
  if (subjectCount === 1) base = 5000;
  else if (subjectCount === 2) base = 10000;
  else if (subjectCount === 3) base = 12000;
  else base = subjectCount * 4000;

  return base * durationMonths;
}
