'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import { Button, Input, Notice, cardClasses } from '@/components/ui';
import UniversityLogo from '@/components/UniversityLogo';
import { FilterDropdown, FilterOptions, FilterRow, RangeSlider, useOpenDropdown } from '@/components/FilterDropdown.client';
import {
  EMPTY_FILTERS,
  IB_BOUNDS,
  RESULT_LABELS,
  SAT_BOUNDS,
  UNIVERSITY_OPTIONS,
  admissionYear,
  curriculumOptions,
  filterRecords,
  hasActiveFilters,
  isRangeActive,
  yearOptions,
} from '@/lib/specs';
import { rememberReturnPath } from '@/lib/postLoginRedirect';

const RESULT_TEXT = { accepted: 'text-green-700', rejected: 'text-red-600', enrolled: 'text-blue-700' };

function track(event, params) {
  try {
    if (typeof window.gtag === 'function') window.gtag('event', event, params);
  } catch {
    // Analytics must never break the page.
  }
}

// One cell of the card's fact table. Every card has the same cells, so records
// can be compared at a glance.
function Fact({ label, value, strong, className = 'text-gray-900' }) {
  return (
    <div className="flex flex-col items-center justify-center px-1 py-2 min-w-0">
      <dt className="text-xs text-gray-500">{label}</dt>
      <dd
        className={`m-0 mt-0.5 leading-tight ${strong ? 'text-xl font-bold' : 'text-sm font-semibold'} ${value ? className : 'text-gray-300'}`}
      >
        {value || '–'}
      </dd>
    </div>
  );
}

function RecordCard({ r, done, busy, disabled, onToggle }) {
  return (
    <li className={cardClasses({ className: 'p-4' })}>
      <div className="flex items-center gap-3">
        <UniversityLogo name={r.university} />
        <div className="min-w-0">
          <h2 className="text-lg font-bold text-gray-900 m-0 leading-snug">{r.university}</h2>
          {r.major && <p className="text-sm text-gray-600 m-0 leading-snug">{r.major}</p>}
        </div>
      </div>

      <dl className="grid grid-cols-5 mt-3 mb-0 rounded-xl border border-gray-200 bg-gray-50 divide-x divide-gray-200">
        <Fact label="IB" value={r.ib_total} strong />
        <Fact label="SAT" value={r.sat_total} strong />
        <Fact label="결과" value={RESULT_LABELS[r.result] || r.result} className={RESULT_TEXT[r.result]} />
        <Fact label="입학" value={admissionYear(r)} />
        <Fact label="과정" value={r.curriculum} />
      </dl>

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
  const [openDropdown, setOpenDropdown] = useOpenDropdown();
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
  const listConfigs = useMemo(
    () => [
      { key: 'uni', label: '대학', options: UNIVERSITY_OPTIONS },
      { key: 'result', label: '결과', options: Object.entries(RESULT_LABELS).map(([value, label]) => ({ value, label })) },
      { key: 'year', label: '입학 연도', options: yearOptions(records).map(v => ({ value: v, label: v })) },
      { key: 'curriculum', label: '과정', options: curriculumOptions(records).map(v => ({ value: v, label: v })) },
    ],
    [records]
  );
  const rangeConfigs = [
    { key: 'ib', label: 'IB 점수', bounds: IB_BOUNDS, step: 1 },
    { key: 'sat', label: 'SAT 점수', bounds: SAT_BOUNDS, step: 10 },
  ];

  function setFilter(name, value) {
    setFilters(prev => ({ ...prev, [name]: value }));
  }

  function openFilter(name, open) {
    setOpenDropdown(open ? name : null);
    if (open) track('spec_filter_used', { filter: name });
  }

  function toggleOption(name, value) {
    const list = filters[name];
    setFilter(name, list.includes(value) ? list.filter(v => v !== value) : [...list, value]);
  }

  // Chip text once a filter is set: the choices themselves when short.
  function chipLabel({ key, label, options }) {
    const chosen = filters[key];
    if (!chosen.length) return label;
    if (chosen.length === 1) return options.find(o => o.value === chosen[0])?.label || label;
    return `${label} (${chosen.length})`;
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
    }
  }

  function renderListFilter(config) {
    const { key, label, options } = config;
    return (
      <div key={key} className="shrink-0">
        <FilterDropdown
          label={label}
          chipLabel={chipLabel(config)}
          active={filters[key].length > 0}
          isOpen={openDropdown === key}
          onOpenChange={open => openFilter(key, open)}
          onClear={() => setFilter(key, [])}
          renderBody={variant => (
            <FilterOptions
              options={options}
              selected={filters[key]}
              onToggle={value => toggleOption(key, value)}
              scrollClass={variant === 'desktop' ? 'max-h-80' : 'max-h-[50vh]'}
            />
          )}
        />
      </div>
    );
  }

  function renderRangeFilter({ key, label, bounds, step }) {
    const range = filters[key];
    const active = isRangeActive(range, bounds);
    const [lo, hi] = range;
    const summary = lo <= bounds[0] ? `${hi} 이하` : hi >= bounds[1] ? `${lo} 이상` : `${lo}–${hi}`;
    return (
      <div key={key} className="shrink-0">
        <FilterDropdown
          label={label}
          chipLabel={active ? `${label.split(' ')[0]} ${summary}` : label}
          active={active}
          isOpen={openDropdown === key}
          onOpenChange={open => openFilter(key, open)}
          onClear={() => setFilter(key, bounds)}
          renderBody={() => (
            <RangeSlider
              min={bounds[0]}
              max={bounds[1]}
              step={step}
              value={range}
              onChange={value => setFilter(key, value)}
              format={value => (value === bounds[0] ? `${value} 이하` : `${value}`)}
              caption={label}
            />
          )}
        />
      </div>
    );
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

      <FilterRow>
        {listConfigs.slice(0, 2).map(renderListFilter)}
        {rangeConfigs.map(renderRangeFilter)}
        {listConfigs.slice(2).map(renderListFilter)}
        {hasActiveFilters(filters) && (
          <button
            type="button"
            onClick={() => setFilters(EMPTY_FILTERS)}
            className="shrink-0 whitespace-nowrap text-sm text-gray-500 hover:text-red-500 transition-colors ml-1 pr-4 sm:pr-0"
          >
            필터 초기화
          </button>
        )}
      </FilterRow>

      <p className="text-xs text-gray-500 mt-0 mb-2 px-1">{visible.length}건</p>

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
