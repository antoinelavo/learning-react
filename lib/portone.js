// lib/portone.js
// Server-side helpers for PortOne V2 (https://developers.portone.io), used by
// every card payment: marketplace, 플러스 and premium (lib/portoneActivation.js). Auth is the API secret in the Authorization header.
// Never trust a browser or webhook payload: always re-fetch the payment from
// PortOne here before marking an order paid.
const PORTONE_API_BASE = 'https://api.portone.io';

function requireEnv(name) {
  const value = process.env[name];
  if (!value) throw new Error(`Missing required env var: ${name}`);
  return value;
}

function authHeaders() {
  return {
    'Content-Type': 'application/json',
    Authorization: `PortOne ${requireEnv('PORTONE_API_SECRET')}`,
  };
}

// Returns { ok, data }. On success data is the PortOne payment object:
// { status: 'PAID' | 'READY' | ..., amount: { total }, ... }.
export async function getPayment(paymentId) {
  const res = await fetch(`${PORTONE_API_BASE}/payments/${encodeURIComponent(paymentId)}`, {
    headers: authHeaders(),
    cache: 'no-store',
  });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, data };
}

// Cancels (fully refunds) a paid payment. Returns { ok, data }.
export async function cancelPayment(paymentId, reason) {
  const res = await fetch(`${PORTONE_API_BASE}/payments/${encodeURIComponent(paymentId)}/cancel`, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify({ reason }),
  });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, data };
}
