'use client';

import { cardClasses } from '@/components/ui';
import { formatStat } from './formatStat';

// Student vs. hagwon request details. Values are "-" while loading or when a
// query failed.
export default function RequestStatsTable({ stats }) {
  const rows = [
    { label: '전체 요청', student: stats?.studentJobs, hagwon: stats?.hagwonRequests },
    { label: '이번 주 신규', student: stats?.studentNew, hagwon: stats?.hagwonNew },
    { label: '모집중', student: stats?.studentOpen, hagwon: stats?.hagwonOpen },
    { label: '마감', student: stats?.studentClosed, hagwon: stats?.hagwonClosed },
    { label: '조회수', student: stats?.studentViews, hagwon: stats?.hagwonViews },
    { label: '평균 조회수', student: stats?.avgStudentViews, hagwon: stats?.avgHagwonViews },
    { label: '뉴스레터 구독자', student: stats?.studentSubs, hagwon: stats?.hagwonSubs },
  ];

  return (
    <div className={cardClasses({ className: 'overflow-hidden' })}>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="bg-gray-50 border-b border-gray-200 text-xs font-medium text-gray-500">
              <th scope="col" className="text-left px-4 py-2.5">요청 현황</th>
              <th scope="col" className="text-right px-4 py-2.5">학생</th>
              <th scope="col" className="text-right px-4 py-2.5">학원</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row, i) => (
              <tr key={row.label} className={i !== rows.length - 1 ? 'border-b border-gray-100' : ''}>
                <td className="px-4 py-2.5 text-gray-600 whitespace-nowrap">{row.label}</td>
                <td className="px-4 py-2.5 text-right font-semibold text-gray-900">{formatStat(row.student)}</td>
                <td className="px-4 py-2.5 text-right font-semibold text-gray-900">{formatStat(row.hagwon)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
