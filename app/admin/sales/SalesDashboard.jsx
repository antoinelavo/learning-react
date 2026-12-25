'use client';

// /admin/sales: orders (confirm, refund), sales numbers and drop-off.
import { useCallback, useEffect, useState } from 'react';
import { authFetch } from '@/lib/authFetch';
import { Notice, Tabs, cardClasses } from '@/components/ui';
import OrderList from './OrderList';
import { PRODUCT_LABELS, METHOD_LABELS, STEP_LABELS, won } from './format';

const PERIODS = [
  { value: 30, label: '30일' },
  { value: 90, label: '90일' },
  { value: 0, label: '전체' },
];

function Section({ title, children }) {
  return (
    <section>
      <h2 className="mb-3 text-base font-semibold text-gray-900">{title}</h2>
      {children}
    </section>
  );
}

function Stat({ label, value, hint }) {
  return (
    <div className={cardClasses({ padding: 'sm' })}>
      <div className="text-sm text-gray-500">{label}</div>
      <div className="mt-1 text-2xl sm:text-3xl font-bold tracking-tight text-gray-900 break-words">{value}</div>
      <div className="mt-1 min-h-[1rem] text-xs text-gray-400">{hint}</div>
    </div>
  );
}

// First column is the label; the rest are right-aligned numbers.
function Table({ title, head, rows }) {
  return (
    <div className={cardClasses({ padding: 'sm', className: 'overflow-x-auto' })}>
      {title && <h3 className="mb-2 text-sm font-semibold text-gray-800">{title}</h3>}
      {rows.length === 0 ? (
        <p className="text-sm text-gray-500">데이터가 없습니다.</p>
      ) : (
        <table className="w-full text-sm">
          <thead className="text-xs text-gray-500">
            <tr>
              {head.map((h, i) => (
                <th key={h} className={`py-1.5 font-medium whitespace-nowrap ${i ? 'text-right pl-3' : 'text-left'}`}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row[0]} className="border-t border-gray-100">
                {row.slice(1).map((cell, i) => (
                  <td
                    key={i}
                    className={i ? 'py-1.5 pl-3 text-right tabular-nums whitespace-nowrap text-gray-700' : 'py-1.5 text-gray-800'}
                  >
                    {cell}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

// People reaching each step; bar length is relative to the first step.
function Funnel({ steps }) {
  const top = Math.max(1, ...steps.map((s) => s.people));
  return (
    <ol className={cardClasses({ padding: 'sm', className: 'space-y-3' })}>
      {steps.map((s, i) => {
        const previous = steps[i - 1]?.people;
        return (
          <li key={s.step}>
            <div className="flex justify-between gap-3 text-sm">
              <span className="text-gray-700">{STEP_LABELS[s.step]}</span>
              <span className="tabular-nums text-gray-900 font-semibold">
                {s.people.toLocaleString()}명
                {previous >= s.people && previous > 0 && (
                  <span className="ml-1 text-xs font-normal text-gray-500">
                    (이전 단계의 {Math.round((s.people / previous) * 100)}%)
                  </span>
                )}
              </span>
            </div>
            <div className="mt-1 h-2 rounded bg-gray-100">
              <div className="h-2 rounded bg-blue-600" style={{ width: `${(s.people / top) * 100}%` }} />
            </div>
          </li>
        );
      })}
    </ol>
  );
}

export default function SalesDashboard() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [days, setDays] = useState(0);
  const [includeTest, setIncludeTest] = useState(false);

  const load = useCallback(async () => {
    const res = await authFetch(`/api/admin/sales?days=${days}${includeTest ? '&test=1' : ''}`);
    if (!res.ok) {
      setError('데이터를 불러오지 못했습니다.');
      return;
    }
    setError('');
    setData(await res.json());
  }, [days, includeTest]);

  useEffect(() => {
    load();
  }, [load]);

  if (error) return <Notice color="red">{error}</Notice>;
  if (!data) return <div className="text-center text-gray-500 py-10">불러오는 중...</div>;

  const { sales, dropOff, orders } = data;
  const moneyRows = (rows, label) =>
    rows.map((r) => [r.key, label(r.key), r.count.toLocaleString(), won(r.net)]);

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-bold text-gray-900">결제·매출</h1>
        <label className="flex items-center gap-2 text-sm text-gray-600">
          <input type="checkbox" checked={includeTest} onChange={(e) => setIncludeTest(e.target.checked)} />
          테스트 포함
        </label>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Stat
          label="순매출"
          value={won(sales.total.net)}
          hint={sales.total.refunded ? `환불 ${won(sales.total.refunded)} 제외` : '전체 기간'}
        />
        <Stat label="결제" value={`${sales.total.count.toLocaleString()}건`} hint="환불 포함" />
        <Stat label="구매자" value={`${sales.total.buyers.toLocaleString()}명`} />
        <Stat label="재구매자" value={`${sales.total.repeatBuyers.toLocaleString()}명`} hint="2회 이상 결제" />
      </div>

      <Section title="주문">
        <OrderList orders={orders} onChanged={load} />
      </Section>

      <Section title="매출">
        <div className="space-y-3">
          <Table
            title="월별"
            head={['월', '건수', '환불', '순매출']}
            rows={sales.byMonth.map((r) => [r.key, r.key, r.count.toLocaleString(), won(r.refunded), won(r.net)])}
          />
          <div className="grid gap-3 md:grid-cols-3">
            <Table title="상품별" head={['상품', '건수', '순매출']} rows={moneyRows(sales.byProduct, (k) => PRODUCT_LABELS[k])} />
            <Table title="결제 방법별" head={['방법', '건수', '순매출']} rows={moneyRows(sales.byMethod, (k) => METHOD_LABELS[k])} />
            <Table title="과목별 (프리미엄)" head={['과목', '건수', '순매출']} rows={moneyRows(sales.bySubject, (k) => k)} />
          </div>
          <Table
            title="재구매 선생님"
            head={['이름', '횟수', '순매출']}
            rows={sales.repeat.map((r) => [r.key, r.name || '—', `${r.orders}회`, won(r.net)])}
          />
        </div>
      </Section>

      <Section title="이탈 분석">
        <div className="space-y-3">
          <Tabs tabs={PERIODS} value={days} onChange={setDays} className="max-w-xs" />
          <Funnel steps={dropOff.funnel} />
          <div className="grid gap-3 md:grid-cols-2">
            <Table
              title="미결제 주문"
              head={['방법', '건수', '금액']}
              rows={dropOff.unpaid.map((r) => [r.key, METHOD_LABELS[r.key], r.count.toLocaleString(), won(r.amount)])}
            />
            <Table
              title="실패·중단 이유"
              head={['이유', '횟수']}
              rows={dropOff.reasons.map((r) => [
                r.reason,
                <span key="reason" className="break-all">{r.reason}</span>,
                r.count.toLocaleString(),
              ])}
            />
          </div>
        </div>
      </Section>
    </div>
  );
}
