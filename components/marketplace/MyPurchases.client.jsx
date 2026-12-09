'use client';

// 내 구매: the caller's purchases with download buttons.
import { Fragment, useEffect, useState } from 'react';
import { Badge, Button, Card, Notice } from '@/components/ui';
import { apiJson, errorText } from '@/lib/marketplaceClient';
import { docTypeLabel, formatKrw, isStory, REFUND_WINDOW_DAYS } from '@/lib/marketplace';

export default function MyPurchases() {
  const [orders, setOrders] = useState(null);
  const [error, setError] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const [reading, setReading] = useState(null); // { id, title, body }

  const load = async () => {
    const { ok, data } = await apiJson('/api/marketplace/my-orders');
    if (ok) setOrders(data.orders);
    else setError(errorText(data.error));
  };
  useEffect(() => { load(); }, []);

  const download = async (id) => {
    if (!window.confirm('파일을 내려받으면 환불이 불가능합니다. 내려받을까요?')) return;
    setBusyId(id);
    setError(null);
    const { ok, data } = await apiJson(`/api/marketplace/orders/${id}/download`, { method: 'POST' });
    setBusyId(null);
    if (ok) {
      window.location.href = data.url;
      load();
    } else {
      setError(errorText(data.error));
    }
  };

  // 합격 스토리: the text is returned by the API and shown inline.
  const read = async (o) => {
    if (!o.downloaded && !window.confirm('열람하면 환불이 불가능합니다. 열람할까요?')) return;
    setBusyId(o.id);
    setError(null);
    const { ok, data } = await apiJson(`/api/marketplace/orders/${o.id}/story`, { method: 'POST' });
    setBusyId(null);
    if (ok) {
      setReading({ id: o.id, title: data.title, body: data.body });
      load();
    } else {
      setError(errorText(data.error));
    }
  };

  if (orders === null && !error) return <p className="text-center text-gray-500 py-8">불러오는 중…</p>;

  return (
    <div className="space-y-3">
      {error && <Notice color="red" compact>{error}</Notice>}
      {orders?.length === 0 && (
        <Card padding="sm" className="text-center text-gray-600">
          <p className="m-0 mb-3">아직 구매한 자료가 없습니다.</p>
          <Button href="/marketplace" variant="tinted" size="sm">자료 마켓 보기</Button>
        </Card>
      )}
      {orders?.map((o) => (
        <Fragment key={o.id}>
        <Card padding="sm" className="flex flex-col sm:flex-row sm:items-center gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap gap-1.5 mb-1">
              {o.listing?.doc_type && <Badge>{docTypeLabel(o.listing.doc_type)}</Badge>}
              {o.status === 'refunded' && <Badge color="gray">환불됨</Badge>}
            </div>
            <p className="font-bold m-0 truncate">{o.listing?.title}</p>
            <p className="text-sm text-gray-500 m-0">
              {formatKrw(o.price_krw)} · {new Date(o.paid_at).toLocaleDateString('ko-KR')}
              {o.refundable && ` · ${isStory(o.listing?.doc_type) ? '열람' : '내려받기'} 전 ${REFUND_WINDOW_DAYS}일 이내 환불 가능`}
            </p>
          </div>
          {o.status === 'paid' && (
            <div className="flex gap-2">
              {o.listing?.slug && (
                <Button href={`/marketplace/${o.listing.slug}`} variant="secondary" size="sm">자료 보기</Button>
              )}
              {isStory(o.listing?.doc_type) ? (
                <Button size="sm" onClick={() => read(o)} disabled={busyId === o.id}>
                  {busyId === o.id ? '준비 중…' : '읽기'}
                </Button>
              ) : (
                <Button size="sm" onClick={() => download(o.id)} disabled={busyId === o.id}>
                  {busyId === o.id ? '준비 중…' : '내려받기'}
                </Button>
              )}
            </div>
          )}
        </Card>
        {reading?.id === o.id && (
          <Card padding="sm">
            <p className="whitespace-pre-line text-gray-800 m-0 mb-3">{reading.body}</p>
            <Button variant="secondary" size="sm" onClick={() => setReading(null)}>닫기</Button>
          </Card>
        )}
        </Fragment>
      ))}
      {orders?.some((o) => o.refundable) && (
        <p className="text-xs text-gray-500 m-0">
          환불은 운영팀에 요청해주세요. 파일을 내려받거나 스토리를 열람하면 환불할 수 없습니다.
        </p>
      )}
    </div>
  );
}
