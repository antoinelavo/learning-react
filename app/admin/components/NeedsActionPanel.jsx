'use client';

import { Badge, Button, cardClasses } from '@/components/ui';
import { formatStat } from './formatStat';

// Things waiting for the admin. `null` counts are unknown (loading or failed),
// so the all-clear message only shows once both are known to be 0.
export default function NeedsActionPanel({ pendingTeachers, pendingDeposits }) {
  const items = [
    {
      key: 'teachers',
      label: '선생님 프로필 승인 대기',
      count: pendingTeachers,
      href: '#teacher-approvals',
    },
    {
      key: 'deposits',
      label: '입금 확인 대기',
      count: pendingDeposits,
      href: '/admin/sales',
    },
  ];
  const allClear = items.every((item) => item.count === 0);

  return (
    <section aria-labelledby="needs-action-title" className={cardClasses({ padding: 'sm' })}>
      <h2 id="needs-action-title" className="text-base font-semibold text-gray-900">
        처리 필요
      </h2>
      {allClear ? (
        <p className="mt-3 text-sm text-gray-500">처리할 항목이 없습니다.</p>
      ) : (
        <ul className="mt-3 divide-y divide-gray-100">
          {items.map((item) => (
            <li key={item.key} className="flex items-center justify-between gap-3 py-2.5">
              <div className="flex items-center gap-2 min-w-0">
                <span className="text-sm text-gray-700">{item.label}</span>
                <Badge color={item.count > 0 ? 'yellow' : 'gray'}>{formatStat(item.count)}</Badge>
              </div>
              {item.count > 0 && (
                <Button href={item.href} variant="tinted" size="sm">
                  확인하기
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
