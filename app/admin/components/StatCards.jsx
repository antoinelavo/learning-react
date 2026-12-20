'use client';

import { cardClasses } from '@/components/ui';
import { formatStat } from './formatStat';

function StatCard({ label, value, hint, loading }) {
  return (
    <div className={cardClasses({ padding: 'sm' })}>
      <div className="text-sm text-gray-500">{label}</div>
      {loading ? (
        <div className="mt-2 h-8 w-16 rounded-md bg-gray-100 animate-pulse motion-reduce:animate-none" />
      ) : (
        <div className="mt-1 text-3xl font-bold tracking-tight text-gray-900">{formatStat(value)}</div>
      )}
      <div className="mt-1 min-h-[1rem] text-xs text-gray-400">{loading ? '' : hint}</div>
    </div>
  );
}

function weekHint(value) {
  return value == null ? '' : `이번 주 +${Number(value).toLocaleString()}`;
}

export default function StatCards({ stats }) {
  const loading = stats == null;
  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
      <StatCard label="선생님" value={stats?.approvedTeachers} hint="승인된 선생님" loading={loading} />
      <StatCard label="학생 요청" value={stats?.studentJobs} hint={weekHint(stats?.studentNew)} loading={loading} />
      <StatCard label="학원 요청" value={stats?.hagwonRequests} hint={weekHint(stats?.hagwonNew)} loading={loading} />
      <StatCard
        label="뉴스레터 구독자"
        value={stats?.totalSubs}
        hint={
          stats?.studentSubs == null || stats?.hagwonSubs == null
            ? ''
            : `학생 ${formatStat(stats.studentSubs)} · 학원 ${formatStat(stats.hagwonSubs)}`
        }
        loading={loading}
      />
    </div>
  );
}
