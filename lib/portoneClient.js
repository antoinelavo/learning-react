// lib/portoneClient.js
// Browser-side helper that opens the PortOne payment window (SDK loaded by
// a <Script> tag on the page). The paymentId must be the order id already
// saved in the database; the server finishes the job at /api/portone/return.
// Pay methods: 'CARD' or 'TRANSFER' (instant bank transfer).

export function randomPaymentId() {
  return [...crypto.getRandomValues(new Uint32Array(2))]
    .map((word) => word.toString(16).padStart(8, '0'))
    .join('');
}

// Launch switch. Card / instant-transfer buttons stay hidden from everyone
// until NEXT_PUBLIC_PORTONE_ENABLED=true is set in Vercel. Teachers flagged
// teachers.is_test = true always see them, so payments can be tried on the
// live site (with PortOne's test channel) before real users can.
export function onlinePaymentEnabled(teacher) {
  return process.env.NEXT_PUBLIC_PORTONE_ENABLED === 'true' || teacher?.is_test === true;
}

export function portoneReady() {
  return typeof window !== 'undefined' && typeof window.PortOne !== 'undefined';
}

// Resolves { ok: true } after the window reports success (the caller then
// navigates to the return route), or { ok: false, message } on a
// failure/cancel. On mobile the browser leaves for the PG page and returns
// via redirectUrl instead, so the promise may never resolve there.
export async function requestPortonePayment({ paymentId, orderName, totalAmount, payMethod, customerName }) {
  const storeId = process.env.NEXT_PUBLIC_PORTONE_STORE_ID;
  const channelKey = process.env.NEXT_PUBLIC_PORTONE_CHANNEL_KEY;
  // NEXT_PUBLIC_ vars are baked in at build time: adding them in Vercel
  // only takes effect after a new deploy.
  if (!storeId || !channelKey) {
    return {
      ok: false,
      code: 'MISSING_CONFIG',
      message: 'NEXT_PUBLIC_PORTONE_STORE_ID / NEXT_PUBLIC_PORTONE_CHANNEL_KEY is not set in this deployment',
    };
  }

  const response = await window.PortOne.requestPayment({
    storeId,
    channelKey,
    paymentId,
    orderName,
    totalAmount,
    currency: 'CURRENCY_KRW',
    payMethod,
    customer: { fullName: customerName },
    redirectUrl: `${window.location.origin}/api/portone/return`,
  });

  if (response?.code !== undefined) {
    console.error('PortOne requestPayment failed', response);
    return { ok: false, code: response.code, message: response.message || '알 수 없는 오류' };
  }
  return { ok: true };
}

export function goToReturnRoute(paymentId) {
  window.location.href = `/api/portone/return?paymentId=${encodeURIComponent(paymentId)}`;
}
