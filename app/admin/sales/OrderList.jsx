'use client';

// Orders with the two admin actions: confirm a deposit and refund.
import { useState } from 'react';
import { authFetch } from '@/lib/authFetch';
import { sendPlusEmail, sendPremiumEmail, UPGRADE_EMAIL_FAILED_MESSAGE } from '@/lib/upgradeEmail';
import { Badge, Button, Notice, Tabs, buttonClasses, cardClasses } from '@/components/ui';
import { teacherProfilePath } from '@/lib/teacherProfile';
import { PRODUCT_LABELS, METHOD_LABELS, won, dateTime } from './format';

const TABS = [
  { value: 'deposits', label: '입금 대기' },
  { value: 'paid', label: '결제 완료' },
  { value: 'refunded', label: '환불' },
  { value: 'all', label: '전체' },
];
const FILTERS = {
  deposits: (o) => o.status === 'pending' && o.method === 'manual_bank',
  paid: (o) => o.status === 'paid',
  refunded: (o) => o.status === 'refunded' || o.refundedAmount > 0,
  all: () => true,
};
const STATUS = {
  pending: ['yellow', '미결제'],
  paid: ['green', '결제 완료'],
  refunded: ['gray', '환불됨'],
  failed: ['red', '실패'],
};
const ERRORS = {
  spots_unavailable: '선택한 과목의 프리미엄 자리가 모두 찼습니다.',
  teacher_missing: '선생님 프로필을 찾을 수 없습니다.',
  not_payable: '확인할 수 없는 주문입니다.',
  not_paid: '결제 완료 상태가 아닙니다. 새로고침해주세요.',
  cancel_failed: 'PortOne 결제 취소에 실패했습니다. PortOne 관리자 화면을 확인해주세요.',
  pg_lookup_failed: 'PortOne에서 결제를 조회하지 못했습니다.',
  unauthorized: '로그인이 필요합니다.',
};
const PAGE = 30;

async function post(url, body) {
  const res = await authFetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  return { ok: res.ok, data: await res.json().catch(() => ({})) };
}

export default function OrderList({ orders, onChanged }) {
  const [tab, setTab] = useState('deposits');
  const [limit, setLimit] = useState(PAGE);
  const [busyId, setBusyId] = useState(null);
  const [notice, setNotice] = useState('');

  const rows = orders.filter(FILTERS[tab]);

  async function confirmDeposit(order) {
    if (!window.confirm(`${order.buyerName || '—'} 선생님의 입금 ${won(order.amount)}을 확인 처리하시겠습니까?\n확인 즉시 적용됩니다.`)) return;
    setBusyId(order.orderId);
    try {
      const { ok, data } = await post('/api/admin/sales/confirm', { orderId: order.orderId });
      if (!ok) return alert(ERRORS[data.error] || '처리 중 오류가 발생했습니다.');
      if (!data.alreadyDone) {
        const sent =
          data.product === 'plus' ? await sendPlusEmail(data.teacherId) : await sendPremiumEmail(data.orderRef);
        if (!sent) setNotice(`${UPGRADE_EMAIL_FAILED_MESSAGE} (${order.buyerName})`);
      }
      await onChanged();
    } finally {
      setBusyId(null);
    }
  }

  async function refund(order) {
    const manual = order.method === 'manual_bank';
    const outside = !order.refund?.withinTerms;
    const lines = [
      `${order.buyerName || '—'} 선생님의 ${PRODUCT_LABELS[order.product]} ${won(order.amount)}을 환불합니다.`,
      manual
        ? '입금받은 금액은 직접 송금해야 합니다. 송금한 뒤 확인을 눌러주세요.'
        : '결제 금액이 PortOne을 통해 취소됩니다.',
      '이 주문으로 적용된 혜택은 즉시 제거됩니다.',
    ];
    if (outside) lines.push(`\n⚠ 환불 규정 밖입니다: ${order.refund.reasons.join(', ')}\n그래도 환불할까요?`);
    if (!window.confirm(lines.join('\n'))) return;

    setBusyId(order.orderId);
    try {
      const { ok, data } = await post('/api/admin/sales/refund', { orderId: order.orderId, override: outside });
      if (!ok) {
        // The terms can lapse between loading the list and clicking.
        const detail = data.reasons ? `환불 규정 밖입니다: ${data.reasons.join(', ')}. 다시 눌러 진행하세요.` : null;
        alert(detail || ERRORS[data.error] || '환불 중 오류가 발생했습니다.');
      } else if (data.pending) {
        setNotice('환불을 요청했습니다. PortOne 처리가 끝나면 자동으로 반영됩니다.');
      }
      await onChanged();
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-3">
      <Tabs
        tabs={TABS.map((t) => ({ value: t.value, label: `${t.label} ${orders.filter(FILTERS[t.value]).length}` }))}
        value={tab}
        onChange={(value) => { setTab(value); setLimit(PAGE); }}
      />
      {notice && <Notice color="yellow">{notice}</Notice>}
      {rows.length === 0 ? (
        <p className="text-sm text-gray-500 py-6 text-center">주문이 없습니다.</p>
      ) : (
        <ul className="space-y-2">
          {rows.slice(0, limit).map((order) => (
            <li key={order.orderId} className={cardClasses({ padding: 'sm' })}>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  {order.teacherId ? (
                    <a
                      href={teacherProfilePath({ id: order.teacherId, name: order.buyerName })}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-semibold text-gray-900 hover:underline"
                    >
                      {order.buyerName || '—'}
                    </a>
                  ) : (
                    <span className="font-semibold text-gray-900">{order.buyerName || '—'}</span>
                  )}
                  <p className="text-sm text-gray-600 break-words">
                    {PRODUCT_LABELS[order.product]}
                    {order.subjects?.length ? ` · ${order.subjects.join(', ')}` : ''}
                    {order.months ? ` · ${order.months}개월` : ''}
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <div className="font-semibold text-gray-900 tabular-nums">{won(order.amount)}</div>
                  {order.refundedAmount > 0 && (
                    <div className="text-xs text-gray-500">환불 {won(order.refundedAmount)}</div>
                  )}
                </div>
              </div>

              <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs text-gray-500">
                <Badge color={STATUS[order.status]?.[0]}>{STATUS[order.status]?.[1] || order.status}</Badge>
                <Badge color="gray">{METHOD_LABELS[order.method]}</Badge>
                {order.isTest && <Badge color="purple">테스트</Badge>}
                <span>
                  {order.paidAt ? `결제 ${dateTime(order.paidAt)}` : `요청 ${dateTime(order.createdAt)}`}
                </span>
              </div>

              {order.refund && order.product !== 'marketplace' && (
                <p className={`mt-1 text-xs ${order.refund.withinTerms ? 'text-gray-500' : 'text-red-600'}`}>
                  {order.refund.withinTerms ? '환불 규정 안' : `환불 규정 밖: ${order.refund.reasons.join(', ')}`}
                </p>
              )}

              <div className="mt-3 flex flex-wrap gap-2">
                {order.status === 'pending' && order.method === 'manual_bank' && (
                  <Button size="sm" disabled={busyId === order.orderId} onClick={() => confirmDeposit(order)}>
                    입금 확인
                  </Button>
                )}
                {order.status === 'paid' && order.product !== 'marketplace' && (
                  <Button size="sm" variant="danger" disabled={busyId === order.orderId} onClick={() => refund(order)}>
                    환불
                  </Button>
                )}
                {order.status === 'paid' && order.product === 'marketplace' && (
                  <Button size="sm" variant="secondary" href="/admin/marketplace">
                    자료 마켓에서 환불
                  </Button>
                )}
                {order.receiptUrl && (
                  <a
                    href={order.receiptUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={buttonClasses({ size: 'sm', variant: 'secondary' })}
                  >
                    영수증
                  </a>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
      {rows.length > limit && (
        <Button variant="secondary" fullWidth onClick={() => setLimit(limit + PAGE)}>
          더 보기
        </Button>
      )}
    </div>
  );
}
