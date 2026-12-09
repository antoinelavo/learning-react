'use client';

// 자료 판매 tab: verification status, own listings, sales and payouts.
import { useEffect, useState } from 'react';
import { Badge, Button, Card, Notice } from '@/components/ui';
import { apiJson } from '@/lib/marketplaceClient';
import { docTypeLabel, formatKrw, isStory, LISTING_STATUS_LABELS } from '@/lib/marketplace';
import ListingForm from './ListingForm.client';

const STATUS_COLOR = { pending: 'yellow', approved: 'green', rejected: 'red', unpublished: 'gray' };

export default function SellerPanel() {
  const [state, setState] = useState(null);
  const [form, setForm] = useState(null); // null | 'new' | listing
  const [error, setError] = useState(null);

  const load = async () => {
    const { ok, data } = await apiJson('/api/marketplace/seller');
    if (ok) setState(data);
    else setError('불러오지 못했습니다. 잠시 후 다시 시도해주세요.');
  };
  useEffect(() => { load(); }, []);

  const unpublish = async (id) => {
    if (!window.confirm('판매를 중지할까요? 이미 구매한 사람은 계속 내려받을 수 있습니다.')) return;
    const { ok } = await apiJson(`/api/marketplace/listings/${id}`, { method: 'PATCH', body: { action: 'unpublish' } });
    if (ok) load();
    else setError('판매 중지에 실패했습니다.');
  };

  if (error) return <Notice color="red">{error}</Notice>;
  if (!state) return <p className="text-center text-gray-500 py-8">불러오는 중…</p>;
  if (!state.eligible) {
    return (
      <Card className="text-center text-gray-600">
        {state.reason === 'beta' ? '자료 판매는 곧 오픈합니다.' : '프로필 승인 완료 후 이용할 수 있습니다.'}
      </Card>
    );
  }

  const verification = state.verification;
  const verified = verification?.status === 'approved';

  return (
    <div className="space-y-5">
      <Card padding="sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold m-0 mb-1">판매자 인증</h2>
            {!verification && <p className="text-sm text-gray-600 m-0">재학·입학 증빙을 제출하고 승인받으면 자료를 판매할 수 있습니다.</p>}
            {verification?.status === 'pending' && <p className="text-sm text-gray-600 m-0">증빙 서류를 검토 중입니다.</p>}
            {verification?.status === 'rejected' && (
              <p className="text-sm text-red-600 m-0">반려되었습니다{verification.reject_reason ? `: ${verification.reject_reason}` : ''}</p>
            )}
            {verified && <Badge color="green">인증 완료</Badge>}
          </div>
          {(!verification || verification.status === 'rejected') && (
            <Button href="/marketplace/verify" size="sm">{verification ? '다시 제출' : '인증하기'}</Button>
          )}
        </div>
      </Card>

      {verified && (
        <>
          <div className="grid grid-cols-3 gap-3 text-center">
            <Card padding="sm"><p className="text-xs text-gray-500 m-0">판매</p><p className="text-lg font-bold m-0">{state.sales.count}건</p></Card>
            <Card padding="sm"><p className="text-xs text-gray-500 m-0">누적 정산액</p><p className="text-lg font-bold m-0">{formatKrw(state.sales.earnedKrw)}</p></Card>
            <Card padding="sm"><p className="text-xs text-gray-500 m-0">정산 예정</p><p className="text-lg font-bold m-0">{formatKrw(state.sales.unpaidKrw)}</p></Card>
          </div>

          {form ? (
            <ListingForm
              listing={typeof form === 'string' ? null : form}
              initialDocType={form === 'newStory' ? 'story' : undefined}
              onCancel={() => setForm(null)}
              onDone={() => { setForm(null); load(); }}
            />
          ) : (
            <div className="flex flex-wrap gap-2">
              <Button onClick={() => setForm('new')}>새 자료 등록</Button>
              <Button variant="secondary" onClick={() => setForm('newStory')}>새 합격 스토리 등록</Button>
            </div>
          )}

          <div className="space-y-3">
            {state.listings.length === 0 && <p className="text-sm text-gray-500">등록한 자료가 없습니다.</p>}
            {state.listings.map((l) => (
              <Card key={l.id} padding="sm" className="space-y-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge color={STATUS_COLOR[l.status]}>{LISTING_STATUS_LABELS[l.status]}</Badge>
                  <Badge>{docTypeLabel(l.doc_type)}</Badge>
                  {isStory(l.doc_type)
                    ? <Badge color="gray">{l.story_university} · {l.story_curriculum}</Badge>
                    : <Badge color="gray">{l.subject}{l.level ? ` ${l.level}` : ''}</Badge>}
                </div>
                <p className="font-bold m-0">{l.title}</p>
                <p className="text-sm text-gray-500 m-0">{formatKrw(l.price_krw)}{!isStory(l.doc_type) && ` · ${l.page_count}쪽`}</p>
                {l.status === 'rejected' && l.reject_reason && (
                  <Notice color="red" compact>반려 사유: {l.reject_reason}</Notice>
                )}
                <div className="flex gap-2">
                  {l.status === 'approved' && <Button href={`/marketplace/${l.slug}`} variant="secondary" size="sm">자료 보기</Button>}
                  <Button variant="secondary" size="sm" onClick={() => setForm(l)}>수정</Button>
                  {l.status === 'approved' && <Button variant="danger" size="sm" onClick={() => unpublish(l.id)}>판매 중지</Button>}
                </div>
              </Card>
            ))}
          </div>

          {state.payouts.length > 0 && (
            <div>
              <h2 className="text-base font-bold mb-2">정산 내역</h2>
              <ul className="list-none p-0 m-0 space-y-1 text-sm">
                {state.payouts.map((p) => (
                  <li key={p.id} className="flex justify-between border-b border-gray-100 py-1">
                    <span>{p.period_month.slice(0, 7)} 판매분</span>
                    <span className="font-medium">{formatKrw(p.seller_earning_krw)}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}
    </div>
  );
}
