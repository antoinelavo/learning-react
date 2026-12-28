// Whether a paid order fits the refund terms. Pure: the admin page shows the
// answer and /api/admin/sales/refund enforces it (an admin can override).
//
//   플러스: within 7 days, and fewer than 3 contacts viewed since paying.
//   Premium: within 7 days.

export const REFUND_WINDOW_DAYS = 7;
export const PLUS_REVEAL_LIMIT = 3;

export function refundCheck({ product, paidAt, revealsSincePaid = 0 }, now = new Date()) {
  const reasons = [];
  if (!paidAt) {
    reasons.push('결제일 기록이 없습니다');
  } else if (now - new Date(paidAt) > REFUND_WINDOW_DAYS * 86_400_000) {
    reasons.push(`결제 후 ${REFUND_WINDOW_DAYS}일이 지났습니다`);
  }
  if (product === 'plus' && revealsSincePaid >= PLUS_REVEAL_LIMIT) {
    reasons.push(`결제 후 연락처를 ${revealsSincePaid}건 열람했습니다`);
  }
  return { withinTerms: reasons.length === 0, reasons };
}
