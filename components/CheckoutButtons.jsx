'use client';

// The payment buttons shared by the 플러스 and premium cards: 카드 결제,
// 실시간 계좌이체 and 무통장 입금, whichever the server has open. The server
// creates the order and sets the price (/api/orders).
import { useEffect, useState } from 'react';
import { authFetch } from '@/lib/authFetch';
import { payWithPortOne } from '@/lib/portoneClient';
import { logPaymentEvent } from '@/lib/paymentEvents';
import BuyerContactFields, { useBuyerContact } from '@/components/BuyerContactFields';
import { Button, Notice } from '@/components/ui';

const LABELS = { card: '카드 결제', transfer: '실시간 계좌이체', manual_bank: '무통장 입금' };

const ERRORS = {
  unauthorized: '로그인이 필요합니다.',
  method_unavailable: '지금은 사용할 수 없는 결제 방법입니다. 새로고침 후 다시 시도해주세요.',
  not_approved: '프로필 승인 완료 후 이용할 수 있습니다.',
  already_plus: '이미 플러스 회원입니다.',
  invalid_subjects: '과목 선택을 확인해주세요.',
  amount_too_large: '1회 결제 금액을 초과했습니다. 나누어 결제해주세요.',
  spots_unavailable: '선택한 과목의 프리미엄 자리가 모두 찼습니다.',
};

export default function CheckoutButtons({ teacherId, product, subjects, months, disabled = false, pendingNote }) {
  const buyer = useBuyerContact();
  const [methods, setMethods] = useState(null); // null while loading
  const [fixedPhone, setFixedPhone] = useState(null); // set: don't ask the buyer
  const [busy, setBusy] = useState(null); // the method being started
  const [deposit, setDeposit] = useState(null); // { amount }

  useEffect(() => {
    if (!teacherId) return;
    let cancelled = false;
    authFetch(`/api/orders?teacherId=${teacherId}`)
      .then((res) => (res.ok ? res.json() : Promise.reject(res.status)))
      .then((data) => {
        if (cancelled) return;
        setFixedPhone(data.buyerPhone);
        setMethods(data.methods);
      })
      .catch((err) => {
        console.error('payment methods not loaded:', err);
        if (!cancelled) setMethods([]);
      });
    return () => { cancelled = true; };
  }, [teacherId]);

  // A different selection needs a new deposit request.
  const selection = `${(subjects || []).join(',')}/${months || ''}`;
  useEffect(() => { setDeposit(null); }, [selection]);

  const pay = async (method) => {
    if (busy) return;
    logPaymentEvent('pay_clicked', { product, method });

    // Inicis needs a mobile number and an email.
    const contact = method === 'manual_bank' ? null : buyer.validate(fixedPhone);
    if (method !== 'manual_bank' && !contact) return;

    setBusy(method);
    try {
      const res = await authFetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ teacherId, product, method, subjects, months }),
      });
      const order = await res.json().catch(() => ({}));
      if (!res.ok) {
        logPaymentEvent('checkout_failed', { product, method, reason: order.error || `http_${res.status}` });
        alert(ERRORS[order.error] || '결제 준비 중 오류가 발생했습니다. 다시 시도해주세요.');
        setBusy(null);
        return;
      }

      if (method === 'manual_bank') {
        setDeposit({ amount: order.amount });
        setBusy(null);
        return;
      }

      // Opens PortOne's payment window. It only returns here if the window
      // failed or the buyer didn't pay.
      const result = await payWithPortOne({ order, customerPhone: contact.phoneNumber, customerEmail: contact.email });
      if (!result.ok) {
        logPaymentEvent('checkout_failed', { orderId: order.orderId, reason: result.reason });
        alert(`결제 실패: ${result.message}`);
        setBusy(null);
      }
    } catch (error) {
      console.error('checkout failed:', error);
      logPaymentEvent('checkout_failed', { product, method, reason: String(error?.message || error) });
      alert('결제 처리 중 오류가 발생했습니다. 다시 시도해주세요.');
      setBusy(null);
    }
  };

  if (methods === null) return <p className="text-sm text-gray-400 text-center mt-6">결제 방법 불러오는 중...</p>;
  if (methods.length === 0) {
    return <Notice color="yellow" className="mt-6 text-center">지금은 결제할 수 없습니다. 잠시 후 다시 시도해주세요.</Notice>;
  }

  return (
    <div className="mt-6">
      {methods.some((m) => m !== 'manual_bank') && (
        <BuyerContactFields
          contact={buyer}
          hidePhone={Boolean(fixedPhone)}
          disabled={Boolean(busy)}
          className="mb-4 max-w-sm mx-auto"
        />
      )}

      <div className="flex flex-col sm:flex-row justify-center gap-2">
        {methods.map((method) => (
          <Button
            key={method}
            onClick={() => pay(method)}
            disabled={disabled || Boolean(busy) || (method === 'manual_bank' && Boolean(deposit))}
            loading={busy === method}
            size="lg"
            className="sm:flex-1"
          >
            {LABELS[method]}
          </Button>
        ))}
      </div>

      {deposit && (
        <div className="mt-4 p-4 bg-gray-50 rounded-lg border text-center">
          <div className="text-sm text-gray-600 mb-1">입금 계좌</div>
          <div className="text-lg font-mono font-semibold text-gray-900">
            {process.env.NEXT_PUBLIC_BANK_ACCOUNT || '계좌 정보를 불러올 수 없습니다'}
          </div>
          <div className="text-sm text-gray-500 mt-1">예금주: {process.env.NEXT_PUBLIC_BANK_HOLDER || ''}</div>
          <div className="text-sm text-gray-500 mt-1">입금 금액: ₩{deposit.amount.toLocaleString()}</div>
          <div className="text-sm text-gray-700 mt-2">{pendingNote}</div>
        </div>
      )}
    </div>
  );
}
