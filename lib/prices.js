// The one price list for 플러스 and premium. The browser shows these and the
// server charges them (/api/orders), so they can't drift apart. The 5-spot
// limit is also enforced in the database (fulfil_order).

export const PLUS_PRICE = 9000;

export const PREMIUM_SPOTS_PER_SUBJECT = 5;
export const PREMIUM_MAX_MONTHS = 12;
// The payment review policy caps a single card or bank charge.
export const MAX_SINGLE_PAYMENT = 60000;

export function premiumMonthlyPrice(subjectCount) {
  if (subjectCount <= 0) return 0;
  if (subjectCount === 1) return 5000;
  if (subjectCount === 2) return 10000;
  if (subjectCount === 3) return 12000;
  return subjectCount * 4000;
}

export function premiumPrice(subjectCount, months) {
  return premiumMonthlyPrice(subjectCount) * months;
}
