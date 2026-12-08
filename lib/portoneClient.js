// lib/portoneClient.js
// Browser helper: opens the PortOne payment window for an order that already
// exists as a `pending` row (payments / payment_request). Afterwards the
// browser goes to /api/portone/complete, which confirms the payment with
// PortOne on the server and activates the product. On mobile PortOne does
// the same redirect itself.
//
// Returns { ok: false, message } when the window could not open or the buyer
// did not pay; on success it navigates away and never returns.
export async function payWithPortOne({ orderId, orderName, amount, customerName }) {
  try {
    const configRes = await fetch('/api/portone/config');
    if (!configRes.ok) return { ok: false, message: '결제 설정이 아직 완료되지 않았습니다.' };
    const { storeId, channelKey } = await configRes.json();

    // Inicis V2 also requires the buyer's email.
    const { supabase } = await import('@/lib/supabase');
    const { data: { session } } = await supabase.auth.getSession();
    const email = session?.user?.email;

    const completeUrl = `${window.location.origin}/api/portone/complete?orderId=${encodeURIComponent(orderId)}`;
    const PortOne = await import('@portone/browser-sdk/v2');
    const response = await PortOne.requestPayment({
      storeId,
      channelKey,
      paymentId: orderId,
      orderName,
      totalAmount: amount,
      currency: 'CURRENCY_KRW',
      payMethod: 'CARD',
      // Inicis V2 requires the buyer's name.
      customer: { fullName: customerName || '구매자', ...(email ? { email } : {}) },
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
