'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/contexts/AuthContext';
import { Badge, Button, Card, Notice, Tabs } from '@/components/ui';
import { apiJson, errorText } from '@/lib/marketplaceClient';
import { docTypeLabel, formatKrw, isStory, LISTING_STATUS_LABELS, REPORT_REASONS } from '@/lib/marketplace';

const fmtDate = (d) => (d ? new Date(d).toLocaleDateString('ko-KR') : '');

// Loads one admin list and exposes a reload.
function useAdminList(url, key) {
  const [items, setItems] = useState(null);
  const [error, setError] = useState(null);
  const load = async () => {
    const { ok, data } = await apiJson(url);
    if (ok) setItems(data[key]);
    else setError(errorText(data.error));
  };
  useEffect(() => { load(); }, [url]);
  return { items, error, setError, load };
}

async function act(url, method, body, { setError, load }) {
  const { ok, data } = await apiJson(url, { method, body });
  if (!ok) setError(errorText(data.error));
  else load();
}

function askReason(label) {
  const reason = window.prompt(label);
  return reason && reason.trim() ? reason.trim() : null;
}

function Listings() {
  const list = useAdminList('/api/marketplace/admin/listings', 'listings');
  const send = (id, action, reason) =>
    act('/api/marketplace/admin/listings', 'PATCH', { id, action, reason }, list);
  if (!list.items) return <p className="text-gray-500">{list.error || '불러오는 중…'}</p>;
  const sorted = [...list.items].sort((a, b) => (a.status === 'pending' ? -1 : 0) - (b.status === 'pending' ? -1 : 0));
  return (
    <div className="space-y-3">
      {list.error && <Notice color="red" compact>{list.error}</Notice>}
      {sorted.length === 0 && <p className="text-gray-500">등록된 자료가 없습니다.</p>}
      {sorted.map((l) => (
        <Card key={l.id} padding="sm" className="space-y-2">
          <div className="flex flex-wrap gap-1.5">
            <Badge color={l.status === 'approved' ? 'green' : l.status === 'pending' ? 'yellow' : 'gray'}>{LISTING_STATUS_LABELS[l.status]}</Badge>
            <Badge>{docTypeLabel(l.doc_type)}</Badge>
            {isStory(l.doc_type)
              ? <Badge color="gray">{l.story_curriculum}</Badge>
              : <Badge color="gray">{l.subject}{l.level ? ` ${l.level}` : ''}</Badge>}
          </div>
          <p className="font-bold m-0">{l.title}</p>
          <p className="text-sm text-gray-500 m-0">{l.seller?.name} · {formatKrw(l.price_krw)}{!isStory(l.doc_type) && ` · ${l.page_count}쪽`} · {fmtDate(l.created_at)}</p>
          {isStory(l.doc_type) && (
            <p className="text-sm m-0">
              {l.story_university} · {l.story_major} · {l.story_curriculum} · {l.story_score} · {l.story_year}년 입학
            </p>
          )}
          <p className="text-sm whitespace-pre-line m-0">{l.description}</p>
          {isStory(l.doc_type) && (
            <details className="text-sm border border-gray-200 rounded-xl p-3">
              <summary className="cursor-pointer font-medium">스토리 본문 ({l.story_body?.length ?? 0}자)</summary>
              <p className="whitespace-pre-line mt-2 mb-0">{l.story_body}</p>
            </details>
          )}
          {l.preview_urls?.length > 0 && (
            <div className="flex gap-2">{l.preview_urls.map((u) => <img key={u} src={u} alt="" className="h-24 rounded border" />)}</div>
          )}
          <div className="flex flex-wrap gap-2">
            {l.pdfUrl && <Button href={l.pdfUrl} external variant="secondary" size="sm" target="_blank" rel="noreferrer">PDF 열기</Button>}
            {(l.status === 'pending' || l.status === 'unpublished') && <Button size="sm" onClick={() => send(l.id, 'approve')}>승인</Button>}
            {l.status === 'pending' && (
              <Button variant="danger" size="sm" onClick={() => { const r = askReason('반려 사유'); if (r) send(l.id, 'reject', r); }}>반려</Button>
            )}
            {l.status === 'approved' && <Button variant="danger" size="sm" onClick={() => send(l.id, 'unpublish')}>판매 중지</Button>}
          </div>
        </Card>
      ))}
    </div>
  );
}

function Verifications() {
  const list = useAdminList('/api/marketplace/admin/verifications', 'verifications');
  const send = (id, action, reason) =>
    act('/api/marketplace/admin/verifications', 'PATCH', { id, action, reason }, list);
  if (!list.items) return <p className="text-gray-500">{list.error || '불러오는 중…'}</p>;
  return (
    <div className="space-y-3">
      {list.error && <Notice color="red" compact>{list.error}</Notice>}
      {list.items.length === 0 && <p className="text-gray-500">제출된 인증이 없습니다.</p>}
      {list.items.map((v) => (
        <Card key={v.id} padding="sm" className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="font-bold m-0">{v.teacher?.name} <span className="font-normal text-gray-500">· {v.teacher?.school}</span></p>
            <p className="text-sm text-gray-500 m-0">{fmtDate(v.created_at)} · {v.status === 'pending' ? '검토 대기' : v.status === 'approved' ? '승인' : `반려: ${v.reject_reason || ''}`}</p>
          </div>
          <div className="flex gap-2">
            <Button href={v.proofUrl} external variant="secondary" size="sm" target="_blank" rel="noreferrer">증빙 열기</Button>
            {v.status !== 'approved' && <Button size="sm" onClick={() => send(v.id, 'approve')}>승인</Button>}
            {v.status === 'pending' && (
              <Button variant="danger" size="sm" onClick={() => { const r = askReason('반려 사유'); if (r) send(v.id, 'reject', r); }}>반려</Button>
            )}
          </div>
        </Card>
      ))}
    </div>
  );
}

function Reports() {
  const list = useAdminList('/api/marketplace/admin/reports', 'reports');
  const send = (id, action) => act('/api/marketplace/admin/reports', 'PATCH', { id, action }, list);
  if (!list.items) return <p className="text-gray-500">{list.error || '불러오는 중…'}</p>;
  return (
    <div className="space-y-3">
      {list.error && <Notice color="red" compact>{list.error}</Notice>}
      {list.items.length === 0 && <p className="text-gray-500">접수된 신고가 없습니다.</p>}
      {list.items.map((r) => (
        <Card key={r.id} padding="sm" className="space-y-2">
          <div className="flex flex-wrap gap-1.5">
            <Badge color={r.status === 'pending' ? 'yellow' : 'gray'}>{r.status === 'pending' ? '대기' : r.status === 'resolved' ? '처리됨' : '기각'}</Badge>
            <Badge color="red">{REPORT_REASONS.find((x) => x.value === r.reason)?.label}</Badge>
          </div>
          <p className="font-bold m-0">
            {r.listing?.slug ? <Link href={`/marketplace/${r.listing.slug}`} className="no-underline">{r.listing.title}</Link> : r.listing?.title}
          </p>
          {r.detail && <p className="text-sm m-0">{r.detail}</p>}
          {r.status === 'pending' && (
            <div className="flex gap-2">
              <Button variant="danger" size="sm" onClick={() => send(r.id, 'unpublish')}>판매 중지</Button>
              <Button variant="secondary" size="sm" onClick={() => send(r.id, 'resolve')}>처리 완료</Button>
              <Button variant="ghost" size="sm" onClick={() => send(r.id, 'dismiss')}>기각</Button>
            </div>
          )}
        </Card>
      ))}
    </div>
  );
}

function Orders() {
  const list = useAdminList('/api/marketplace/admin/orders', 'orders');
  const refund = async (o) => {
    if (!window.confirm(`${o.listing?.title} 주문을 환불할까요? (${formatKrw(o.price_krw)})`)) return;
    await act('/api/marketplace/admin/orders', 'POST', { orderId: o.id }, list);
  };
  const sync = (o) => act('/api/marketplace/admin/orders', 'POST', { orderId: o.id, action: 'sync' }, list);
  if (!list.items) return <p className="text-gray-500">{list.error || '불러오는 중…'}</p>;
  return (
    <div className="space-y-3">
      {list.error && <Notice color="red" compact>{list.error}</Notice>}
      {list.items.length === 0 && <p className="text-gray-500">주문이 없습니다.</p>}
      {list.items.map((o) => (
        <Card key={o.id} padding="sm" className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="font-bold m-0 truncate">{o.listing?.title}</p>
            <p className="text-sm text-gray-500 m-0">
              {o.buyer?.email} · {formatKrw(o.price_krw)} · {fmtDate(o.paid_at || o.created_at)}{o.status === 'pending' ? ' · 결제 대기' : ''}
              {o.downloaded_at ? ' · 내려받음' : ''}{o.status === 'refunded' ? ' · 환불됨' : ''}{o.payout_id ? ' · 정산됨' : ''}
            </p>
          </div>
          {o.status === 'pending' && <Button variant="secondary" size="sm" onClick={() => sync(o)}>결제 확인</Button>}
          {o.refundable && <Button variant="danger" size="sm" onClick={() => refund(o)}>환불</Button>}
        </Card>
      ))}
    </div>
  );
}

function Payouts() {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const load = async () => {
    const res = await apiJson('/api/marketplace/admin/payouts');
    if (res.ok) setData(res.data);
    else setError(errorText(res.data.error));
  };
  useEffect(() => { load(); }, []);

  const pay = async (g) => {
    const t = g.teacher;
    if (!window.confirm(`${t?.name}님께 ${formatKrw(g.sellerEarningKrw)}을(를) 계좌이체로 지급했나요? 지급 완료로 기록합니다.`)) return;
    const { ok, data: res } = await apiJson('/api/marketplace/admin/payouts', {
      method: 'POST',
      body: { teacherId: g.teacherId, month: g.month },
    });
    if (!ok) setError(errorText(res.error));
    else load();
  };

  if (!data) return <p className="text-gray-500">{error || '불러오는 중…'}</p>;
  return (
    <div className="space-y-5">
      {error && <Notice color="red" compact>{error}</Notice>}
      <div>
        <h2 className="text-base font-bold mb-2">정산 대기 (결제 후 7일 경과)</h2>
        {data.due.length === 0 && <p className="text-gray-500">정산할 내역이 없습니다.</p>}
        <div className="space-y-3">
          {data.due.map((g) => (
            <Card key={`${g.teacherId}-${g.month}`} padding="sm" className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="font-bold m-0">{g.teacher?.name} · {g.month.slice(0, 7)} 판매분 ({g.count}건)</p>
                <p className="text-sm m-0">지급액 <strong>{formatKrw(g.sellerEarningKrw)}</strong> (매출 {formatKrw(g.totalSalesKrw)}, 수수료 {formatKrw(g.platformFeeKrw)})</p>
                <p className="text-sm text-gray-500 m-0">
                  {g.teacher?.bank_name} {g.teacher?.bank_account_number} {g.teacher?.bank_account_holder}
                  {!g.teacher?.bank_account_number && '계좌 정보 없음'}
                </p>
              </div>
              <Button size="sm" onClick={() => pay(g)}>지급 완료 기록</Button>
            </Card>
          ))}
        </div>
      </div>
      <div>
        <h2 className="text-base font-bold mb-2">지급 내역</h2>
        <ul className="list-none p-0 m-0 text-sm space-y-1">
          {data.paid.map((p) => (
            <li key={p.id} className="flex justify-between border-b border-gray-100 py-1">
              <span>{p.teacher?.name} · {p.period_month.slice(0, 7)} · {fmtDate(p.paid_at)}</span>
              <span className="font-medium">{formatKrw(p.seller_earning_krw)}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

const TABS = [
  { value: 'listings', label: '자료 심사' },
  { value: 'verifications', label: '판매자 인증' },
  { value: 'reports', label: '신고' },
  { value: 'orders', label: '주문·환불' },
  { value: 'payouts', label: '정산' },
];

export default function AdminMarketplacePage() {
  const { role, loading } = useAuth();
  const router = useRouter();
  const [tab, setTab] = useState('listings');

  useEffect(() => {
    if (!loading && role !== 'admin') {
      alert('Access denied: Admins only.');
      router.push('/');
    }
  }, [loading, role, router]);

  if (loading) return <div className="text-center mt-20">Loading...</div>;
  if (role !== 'admin') return null;

  return (
    <div className="max-w-screen-lg mx-auto pt-6 sm:pt-8 px-4 mb-20">
      <div className="mb-4">
        <h1 className="text-xl font-bold m-0">자료 마켓 관리</h1>
        <Link href="/admin" className="text-sm font-medium text-blue-600 hover:text-blue-700">어드민 홈</Link>
      </div>
      <Tabs className="mb-6" value={tab} onChange={setTab} tabs={TABS} />
      {tab === 'listings' && <Listings />}
      {tab === 'verifications' && <Verifications />}
      {tab === 'reports' && <Reports />}
      {tab === 'orders' && <Orders />}
      {tab === 'payouts' && <Payouts />}
    </div>
  );
}
