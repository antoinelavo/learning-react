// lib/marketplaceClient.js
// Browser helpers for the marketplace: the PortOne checkout and small JSON
// wrappers around authFetch. Client code only.
import { authFetch } from '@/lib/authFetch';
import { rememberReturnPath } from '@/lib/postLoginRedirect';
import { clipOrderName } from '@/lib/portoneClient';

const ERROR_TEXT = {
  unauthorized: '로그인이 필요합니다.',
  checkout_closed: '자료 마켓 결제는 준비 중입니다.',
  own_listing: '내 자료는 구매할 수 없습니다.',
  already_purchased: '이미 구매한 자료입니다.',
  listing_not_found: '판매 중인 자료가 아닙니다.',
  payment_not_configured: '결제 설정이 아직 완료되지 않았습니다.',
  not_paid: '결제가 확인되지 않았습니다.',
  amount_mismatch: '결제 금액이 일치하지 않습니다.',
  not_refundable: '환불할 수 없는 주문입니다.',
  duplicate_purchase: '이미 구매한 자료입니다. 중복 결제된 금액은 자동으로 취소됩니다.',
  cancel_failed: '결제 취소에 실패했습니다.',
};

export function errorText(code) {
  return ERROR_TEXT[code] || '요청을 처리하지 못했습니다. 잠시 후 다시 시도해주세요.';
}

// JSON request with the session token. Returns { ok, data }.
export async function apiJson(url, { method = 'GET', body } = {}) {
  const res = await authFetch(url, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, data };
}

export function goToLogin() {
  rememberReturnPath(window.location.pathname + window.location.search);
  window.location.href = '/login';
}

// Asks PortOne's server (through our route) to confirm and activate the order.
export async function completeOrder(orderId) {
  return apiJson('/api/marketplace/orders/complete', { method: 'POST', body: { orderId } });
}

// Opens the PortOne payment window for a listing.
// Returns { ok: true } after the order is confirmed, or { ok: false, message }.
// On mobile PortOne redirects to /marketplace/checkout/complete instead.
// `contact` ({ phoneNumber, email }) comes from useBuyerContact: Inicis
// requires the buyer's mobile number, and the email when the account has none.
export async function startCheckout(listingId, contact) {
  if (!contact?.phoneNumber) return { ok: false, message: '휴대폰 번호를 입력해주세요.' };
  const order = await apiJson('/api/marketplace/orders', { method: 'POST', body: { listingId } });
  if (!order.ok) return { ok: false, message: errorText(order.data.error) };
  const { orderId, orderName, amount, storeId, channelKey, customer } = order.data;

  const PortOne = await import('@portone/browser-sdk/v2');
  const response = await PortOne.requestPayment({
    storeId,
    channelKey,
    paymentId: orderId,
    orderName: clipOrderName(orderName),
    totalAmount: amount,
    currency: 'CURRENCY_KRW',
    payMethod: 'CARD',
    customer: { ...customer, email: customer?.email || contact.email, phoneNumber: contact.phoneNumber },
    redirectUrl: `${window.location.origin}/marketplace/checkout/complete?orderId=${orderId}`,
  });

  // `code` is set when the window was closed or the payment failed.
  if (response?.code != null) {
    return { ok: false, message: response.message || '결제가 취소되었습니다.' };
  }

  const done = await completeOrder(orderId);
  if (!done.ok) return { ok: false, message: errorText(done.data.error) };
  return { ok: true };
}
