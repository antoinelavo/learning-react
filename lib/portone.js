// lib/portone.js
// Server-side helpers for PortOne V2 (KG이니시스 channel).
// Docs: https://developers.portone.io/api/rest-v2
//
// Auth: Authorization: PortOne <API secret>. The secret is server-only.
// Payments are created in the browser by the PortOne SDK; nothing is
// charged for us to "confirm" afterwards. Instead we fetch the payment by
// its id and trust only what PortOne's API returns (status + amount).
import crypto from 'crypto';

const PORTONE_API_BASE = 'https://api.portone.io';
const WEBHOOK_TOLERANCE_SECONDS = 300;

function requireEnv(name) {
  const value = process.env[name];
  if (!value) throw new Error(`Missing required env var: ${name}`);
  return value;
}

function authHeader() {
  return `PortOne ${requireEnv('PORTONE_API_SECRET')}`;
}

// Looks up a payment by the paymentId we passed to requestPayment.
// `data.status` is "PAID" once the money has been captured, and
// `data.amount.total` is the captured total in KRW.
export async function getPayment(paymentId) {
  const res = await fetch(`${PORTONE_API_BASE}/payments/${encodeURIComponent(paymentId)}`, {
    headers: { Authorization: authHeader() },
  });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, data };
}

// Cancels/refunds a paid payment (full, or partial with `amount`).
// For future admin/refund tooling.
export async function cancelPayment(paymentId, { reason, amount } = {}) {
  const res = await fetch(`${PORTONE_API_BASE}/payments/${encodeURIComponent(paymentId)}/cancel`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: authHeader() },
    body: JSON.stringify({ reason, ...(amount ? { amount } : {}) }),
  });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, data };
}

// Verifies a PortOne webhook (Standard Webhooks scheme): the signature is
// HMAC-SHA256 over `${webhook-id}.${webhook-timestamp}.${rawBody}` keyed
// with the base64 part of the `whsec_...` secret. `rawBody` must be the
// unparsed request text. Returns true only for a fresh, correctly signed
// request.
export function verifyWebhook(rawBody, headers) {
  const id = headers.get('webhook-id');
  const timestamp = headers.get('webhook-timestamp');
  const signatureHeader = headers.get('webhook-signature');
  if (!id || !timestamp || !signatureHeader) return false;

  const ageSeconds = Math.abs(Date.now() / 1000 - Number(timestamp));
  if (!Number.isFinite(ageSeconds) || ageSeconds > WEBHOOK_TOLERANCE_SECONDS) return false;

  const secret = requireEnv('PORTONE_WEBHOOK_SECRET').replace(/^whsec_/, '');
  const expected = crypto
    .createHmac('sha256', Buffer.from(secret, 'base64'))
    .update(`${id}.${timestamp}.${rawBody}`)
    .digest();

  // Header holds space-separated "v1,<base64>" entries.
  return signatureHeader.split(' ').some((entry) => {
    const [version, sig] = entry.split(',');
    if (version !== 'v1' || !sig) return false;
    const actual = Buffer.from(sig, 'base64');
    return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
  });
}
