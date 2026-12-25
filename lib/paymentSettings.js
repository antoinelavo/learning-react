// Server-only payment switches, set in the host's environment variables.
//
//   PAYMENT_METHODS  comma list of card, transfer, manual_bank
//                    (default "card,manual_bank")
//   PAYMENT_MODE     "test" (default): card and transfer are offered to test
//                    teachers only. "live": offered to everyone.
//   PAYMENT_BUYER_PHONE  optional, "010-1234-5678". Sent to PortOne as every
//                    buyer's number, so the phone field is not shown.
//
// A payment made on a PortOne test channel never unlocks anything for a real
// teacher, whatever the mode (lib/portoneActivation.js).

export const PAYMENT_METHODS = ['card', 'transfer', 'manual_bank'];
export const PG_METHODS = ['card', 'transfer'];

export function paymentMode() {
  return process.env.PAYMENT_MODE === 'live' ? 'live' : 'test';
}

// Null when unset or not a Korean number: the buyer is then asked for theirs.
export function fixedBuyerPhone() {
  const value = (process.env.PAYMENT_BUYER_PHONE || '').trim();
  return /^0[0-9-]{8,12}$/.test(value) ? value : null;
}

export function enabledMethods({ isTestTeacher = false } = {}) {
  const wanted = (process.env.PAYMENT_METHODS || 'card,manual_bank')
    .split(',')
    .map((m) => m.trim());
  const pgReady = Boolean(process.env.PORTONE_STORE_ID && process.env.PORTONE_CHANNEL_KEY);
  const pgOpen = pgReady && (paymentMode() === 'live' || isTestTeacher);
  return PAYMENT_METHODS.filter((m) => wanted.includes(m) && (pgOpen || !PG_METHODS.includes(m)));
}
