'use client';

// Landing page for PortOne's redirect (mobile and some card flows): confirms
// the order with our server, then sends the buyer to 내 구매.
import { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Button, Notice } from '@/components/ui';
import { completeOrder, errorText } from '@/lib/marketplaceClient';
import { useAuth } from '@/contexts/AuthContext';

function Complete() {
  const router = useRouter();
  const params = useSearchParams();
  const { user, loading } = useAuth();
  const [error, setError] = useState(null);

  const orderId = params.get('orderId');
  const failedCode = params.get('code');

  useEffect(() => {
    if (loading) return;
    if (failedCode) return setError(params.get('message') || '결제가 취소되었습니다.');
    if (!orderId) return setError('주문 정보가 없습니다.');
    if (!user) return setError('로그인이 필요합니다.');

    let cancelled = false;
    completeOrder(orderId).then(({ ok, data }) => {
      if (cancelled) return;
      if (ok) router.replace('/dashboard?tab=purchases');
      else setError(errorText(data.error));
    });
    return () => { cancelled = true; };
  }, [loading, user, orderId, failedCode]);

  if (error) {
    return (
      <div className="space-y-3">
        <Notice color="red">{error}</Notice>
        <Button href="/marketplace" variant="secondary">자료 마켓으로</Button>
      </div>
    );
  }
  return <p className="text-center text-gray-500 py-10">결제를 확인하고 있습니다…</p>;
}

export default function CheckoutCompletePage() {
  return (
    <main className="max-w-3xl mx-auto px-4 py-8">
      <Suspense fallback={null}>
        <Complete />
      </Suspense>
    </main>
  );
}
