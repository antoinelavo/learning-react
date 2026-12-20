'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { authFetch } from '@/lib/authFetch';
import { useAuth } from '@/contexts/AuthContext';
import { Badge, Button, Chip, Input, Notice, Select, cardClasses } from '@/components/ui';
import {
  EMPTY_FILTERS,
  RESULT_LABELS,
  UNIVERSITY_GROUPS,
  activeFilterCount,
  filterRecords,
  yearOptions,
} from '@/lib/specs';
import { rememberReturnPath } from '@/lib/postLoginRedirect';

const RESULT_COLORS = { accepted: 'green', rejected: 'red', enrolled: 'blue' };

function track(event, params) {
  try {
    if (typeof window.gtag === 'function') window.gtag('event', event, params);
  } catch {
    // Analytics must never break the page.
  }
}

function ScoreBlock({ label, value }) {
  return (
    <div className="rounded-xl bg-gray-50 border border-gray-200 px-3 py-1.5 text-center min-w-[72px]">
      <div className="text-xs text-gray-500">{label}</div>
      <div className="text-xl font-bold text-gray-900 leading-tight">{value}</div>
    </div>
  );
}

function RecordCard({ r, done, busy, disabled, onToggle }) {
  const chips = [r.major, r.admission_year, r.curriculum].filter(Boolean);
  return (
    <li className={cardClasses({ className: 'p-4' })}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-xl font-bold text-gray-900 m-0 leading-snug">{r.university}</h2>
          <div className="mt-1.5">
            <Badge color={RESULT_COLORS[r.result] || 'gray'}>{RESULT_LABELS[r.result] || r.result}</Badge>
          </div>
        </div>
        {(r.ib_total || r.sat_total) && (
          <div className="flex gap-2 shrink-0">
            {r.ib_total && <ScoreBlock label="IB" value={r.ib_total} />}
            {r.sat_total && <ScoreBlock label="SAT" value={r.sat_total} />}
          </div>
        )}
      </div>

      {chips.length > 0 && (
        <div className="flex flex-wrap gap-1.5 mt-3">
          {chips.map(c => (
            <Badge key={c} color="gray">{c}</Badge>
          ))}
        </div>
      )}

      {r.detail && (
        <details className="mt-3 text-sm text-gray-700">
          <summary className="cursor-pointer text-gray-500 font-medium">상세 정보</summary>
          <p className="mt-1.5 mb-0 leading-relaxed">{r.detail}</p>
        </details>
      )}

      <div className="mt-3">
        <Button variant={done ? 'tinted' : 'primary'} size="sm" disabled={disabled || busy} onClick={onToggle}>
          {done ? '신청 완료' : '자세한 합격 스토리 알림 받기'}
        </Button>
        {done && (
          <p className="text-xs text-gray-500 mt-1.5 mb-0">자세한 이야기가 준비되면 이메일로 알려드릴게요.</p>
        )}
      </div>
    </li>
  );
}

export default function SpecsList({ records }) {
  const router = useRouter();
  const { user, loading } = useAuth();
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [showMore, setShowMore] = useState(false);
  const [interested, setInterested] = useState(() => new Set());
  const [interestLoaded, setInterestLoaded] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    setInterestLoaded(false);
    if (!user) {
      setInterested(new Set());
      return;
    }
    let cancelled = false;
    supabase
      .from('spec_record_interest')
      .select('record_id')
      .eq('user_id', user.id)
      .then(({ data, error: err }) => {
        if (cancelled) return;
        if (!err) setInterested(new Set((data || []).map(r => r.record_id)));
        // On error the buttons stay usable; a duplicate insert is treated as success.
        setInterestLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, [user?.id]);

  const visible = useMemo(() => filterRecords(records, filters), [records, filters]);
  const years = useMemo(() => yearOptions(records), [records]);
  const activeCount = activeFilterCount(filters);

  function setFilter(name, value) {
    setFilters(prev => ({ ...prev, [name]: value }));
    if (value !== '' && name !== 'q') track('spec_filter_used', { filter: name });
  }

  async function toggleInterest(recordId) {
    setError('');
    if (!user) {
      rememberReturnPath('/specs');
      router.push('/login');
      return;
    }
    setBusyId(recordId);
    const has = interested.has(recordId);
    const query = has
      ? supabase.from('spec_record_interest').delete().eq('user_id', user.id).eq('record_id', recordId)
      : supabase.from('spec_record_interest').insert({ user_id: user.id, record_id: recordId });
    const { error: err } = await query;
    setBusyId(null);
    // 23505 = already marked (duplicate key): the end state is what was asked.
    if (err && err.code !== '23505') {
      setError('처리하지 못했습니다. 잠시 후 다시 시도해 주세요.');
      return;
    }
    setInterested(prev => {
      const next = new Set(prev);
      if (has) next.delete(recordId);
      else next.add(recordId);
      return next;
    });
    if (!has) {
      track('spec_interest_click', { record_id: recordId });
      // Nudges the teacher by email; a failure must never affect the click.
      authFetch('/api/specs/notify-interest', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ recordId }),
      }).catch(() => {});
    }
  }

  return (
    <>
      <Input
        type="search"
        placeholder="대학교 또는 전공 검색"
        value={filters.q}
        onChange={e => setFilter('q', e.target.value)}
        aria-label="대학교 또는 전공 검색"
        wrapperClassName="mb-3"
      />

      <div className="flex flex-wrap gap-2 mb-3">
        {UNIVERSITY_GROUPS.map(g => (
          <Chip key={g.key} selected={filters.group === g.key} onClick={() => setFilter('group', filters.group === g.key ? '' : g.key)}>
            {g.label}
          </Chip>
        ))}
        <Chip soft selected={showMore} onClick={() => setShowMore(v => !v)}>
          상세 필터
        </Chip>
      </div>

      {showMore && (
        <div className={cardClasses({ className: 'p-4 mb-3 grid grid-cols-2 gap-3' })}>
          <Select label="결과" value={filters.result} onChange={e => setFilter('result', e.target.value)}>
            <option value="">전체</option>
            {Object.entries(RESULT_LABELS).map(([k, v]) => (
              <option key={k} value={k}>{v}</option>
            ))}
          </Select>
          <Select label="커리큘럼" value={filters.curriculum} onChange={e => setFilter('curriculum', e.target.value)}>
            <option value="">전체</option>
            <option value="IB">IB</option>
            <option value="SAT">SAT</option>
            <option value="AP">AP</option>
          </Select>
          <Select label="입학 연도" value={filters.year} onChange={e => setFilter('year', e.target.value)}>
            <option value="">전체</option>
            {years.map(y => (
              <option key={y} value={y}>{y}</option>
            ))}
          </Select>
          <div />
          <Input label="SAT 최소" type="number" inputMode="numeric" min="400" max="1600" value={filters.satMin} onChange={e => setFilter('satMin', e.target.value)} />
          <Input label="SAT 최대" type="number" inputMode="numeric" min="400" max="1600" value={filters.satMax} onChange={e => setFilter('satMax', e.target.value)} />
          <Input label="IB 최소" type="number" inputMode="numeric" min="24" max="45" value={filters.ibMin} onChange={e => setFilter('ibMin', e.target.value)} />
          <Input label="IB 최대" type="number" inputMode="numeric" min="24" max="45" value={filters.ibMax} onChange={e => setFilter('ibMax', e.target.value)} />
        </div>
      )}

      <div className="flex items-center justify-between mb-3 text-sm text-gray-500">
        <span>{visible.length}건</span>
        {activeCount > 0 && (
          <Button variant="ghost" size="sm" onClick={() => setFilters(EMPTY_FILTERS)}>
            필터 초기화
          </Button>
        )}
      </div>

      {error && <Notice color="red" compact className="mb-3">{error}</Notice>}

      {visible.length === 0 ? (
        <p className="text-sm text-gray-500 py-8 text-center">조건에 맞는 합격 정보가 없습니다.</p>
      ) : (
        <ul className="space-y-3 list-none p-0 m-0">
          {visible.map(r => (
            <RecordCard
              key={r.id}
              r={r}
              done={interested.has(r.id)}
              busy={busyId === r.id}
              disabled={loading || (!!user && !interestLoaded)}
              onToggle={() => toggleInterest(r.id)}
            />
          ))}
        </ul>
      )}
    </>
  );
}
