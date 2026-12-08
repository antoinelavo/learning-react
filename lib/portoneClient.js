// lib/portoneClient.js
// Browser helper: opens the PortOne payment window for an order that already
// exists as a `pending` row (payments / payment_request). Afterwards the
// browser goes to /api/portone/complete, which confirms the payment with
// PortOne on the server and activates the product. On mobile PortOne does
// the same redirect itself.

// Inicis cuts long product names (40 bytes in its standard API, a Hangul
// syllable counts as 2), so keep the name short. The order id still ties the
// payment to its row.
export function clipOrderName(name, maxBytes = 40) {
  let bytes = 0;
  let out = '';
  for (const ch of String(name || '')) {
    const size = ch.charCodeAt(0) < 128 ? 1 : 2;
    if (bytes + size > maxBytes) break;
    bytes += size;
    out += ch;
  }
  return out || '결제';
}

// Returns { ok: false, message } when the window could not open or the buyer
// did not pay; on success it navigates away and never returns.
// `customerPhone` (e.g. "010-1234-5678") comes from useBuyerContact.
export async function payWithPortOne({ orderId, orderName, amount, customerName, customerPhone, customerEmail }) {
  try {
    // Inicis V2 requires the buyer's name, email and mobile number.
    if (!customerPhone) return { ok: false, message: '휴대폰 번호를 입력해주세요.' };

    const configRes = await fetch('/api/portone/config');
    if (!configRes.ok) return { ok: false, message: '결제 설정이 아직 완료되지 않았습니다.' };
    const { storeId, channelKey } = await configRes.json();

    let email = customerEmail;
    if (!email) {
      const { supabase } = await import('@/lib/supabase');
      const { data: { session } } = await supabase.auth.getSession();
      email = session?.user?.email;
    }
    if (!email) return { ok: false, message: '이메일 주소를 입력해주세요.' };

    const completeUrl = `${window.location.origin}/api/portone/complete?orderId=${encodeURIComponent(orderId)}`;
    const PortOne = await import('@portone/browser-sdk/v2');
    const response = await PortOne.requestPayment({
      storeId,
      channelKey,
      paymentId: orderId,
      orderName: clipOrderName(orderName),
      totalAmount: amount,
      currency: 'CURRENCY_KRW',
      payMethod: 'CARD',
      customer: { fullName: customerName || '구매자', email, phoneNumber: customerPhone },
      redirectUrl: completeUrl,
    });

    // `code` is set when the window was closed or the payment failed.
    if (response?.code != null) {
      return { ok: false, message: response.message || '결제가 취소되었습니다.' };
    }
    window.location.href = completeUrl;
    return { ok: true };
  } catch (err) {
    // The SDK can throw (blocked popup, script failed to load, ...). Show why.
    console.error('payWithPortOne failed:', err);
    const detail = [err?.name, err?.message].filter(Boolean).join(': ');
    return { ok: false, message: detail ? `결제창을 열지 못했습니다. (${detail.slice(0, 200)})` : '결제창을 열지 못했습니다.' };
  }
}
