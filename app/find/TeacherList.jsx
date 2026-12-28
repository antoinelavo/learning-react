'use client';

import { useState, useEffect } from 'react';
import TeacherCard from '@/components/TeacherCard';
import { supabase } from '@/lib/supabase';
import { FilterDropdown, FilterOptions, FilterRow, RangeSlider, useOpenDropdown } from '@/components/FilterDropdown.client';
import { Input, buttonClasses, chipClasses, SkeletonGroup, Skeleton } from '@/components/ui';
import { TEACHER_PUBLIC_COLUMNS } from '@/lib/teacherColumns';
import {
  SORT_OPTIONS,
  hasRate,
  isRecentlyUpdated,
  sortTeachers,
} from '@/lib/teacherFilters';

function shuffle(array) {
  const a = array.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// 수업료 slider bounds, in 만원/시간. The ends are open: the bottom value means
// "and below", the top "and above".
const RATE_MIN = 2;
const RATE_MAX = 15;

function formatRate(value) {
  return value >= RATE_MAX ? `${RATE_MAX}만원+` : `${value}만원`;
}

function QuestionCta() {
  return (
    <div className="rounded-2xl border border-blue-100 bg-blue-50 px-4 py-5 text-center">
      <p className="text-sm text-gray-700 mt-0 mb-3">
        간단한 질문 몇 개만 답하면, 선생님이 직접 연락드립니다. (약 30초 소요)
      </p>
      <a href="/students/new" className={buttonClasses()}>
        질문 보기
      </a>
    </div>
  );
}

function TeacherGroup({ teachers, startIndex = 0 }) {
  return (
    <div className="bg-white border border-gray-200 rounded-2xl shadow-sm overflow-hidden divide-y divide-gray-200">
      {teachers.map((t, i) => (
        <TeacherCard key={t.id} {...t} badge={t.isPremium ? '추천' : null} priority={startIndex + i === 0} />
      ))}
    </div>
  );
}

// Same row layout as TeacherCard, shown while teachers load.
function TeacherListSkeleton({ count = 6 }) {
  return (
    <SkeletonGroup>
      <Skeleton className="h-3 w-44 mb-3 mx-1" />
      <div className="bg-white border border-gray-200 rounded-2xl shadow-sm overflow-hidden divide-y divide-gray-200">
        {Array.from({ length: count }, (_, i) => (
          <div key={i} className="flex items-center gap-4 md:gap-8 px-4 py-4 sm:px-5 md:px-6 md:py-5">
            <Skeleton className="w-16 h-16 sm:w-20 sm:h-20 shrink-0 rounded-xl" />
            <div className="flex-1 min-w-0">
              <Skeleton className="h-5 w-24" />
              <Skeleton className="h-4 w-40 max-w-full mt-2" />
              <Skeleton className="sm:hidden h-3 w-full mt-3 bg-gray-100" />
              <Skeleton className="sm:hidden h-3 w-2/3 mt-2 bg-gray-100" />
            </div>
            <div className="hidden sm:block flex-1 min-w-0">
              <Skeleton className="h-3 w-full bg-gray-100" />
              <Skeleton className="h-3 w-3/4 mt-2 bg-gray-100" />
            </div>
          </div>
        ))}
      </div>
    </SkeletonGroup>
  );
}

export default function TeacherList() {
  const [allTeachers, setAllTeachers] = useState([]);
  const [filteredTeachers, setFilteredTeachers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filters, setFilters] = useState({ subjects: [], lessonTypes: [], genders: [], ib: [] });
  const [subjectOptions, setSubjectOptions] = useState([]);
  const [openDropdown, setOpenDropdown] = useOpenDropdown();
  const [search, setSearch] = useState('');
  const [rateRange, setRateRange] = useState([RATE_MIN, RATE_MAX]);
  const [recentOnly, setRecentOnly] = useState(false);
  const [sort, setSort] = useState('recommended');

  function toggleFilter(category, value) {
    setFilters(prev => {
      const arr = prev[category];
      const next = arr.includes(value) ? arr.filter(v => v !== value) : [...arr, value];
      return { ...prev, [category]: next };
    });
  }

  function clearCategory(category) {
    setFilters(prev => ({ ...prev, [category]: [] }));
  }

  function clearFilters() {
    setFilters({ subjects: [], lessonTypes: [], genders: [], ib: [] });
    setRecentOnly(false);
    setSearch('');
    setRateRange([RATE_MIN, RATE_MAX]);
  }

  const rateActive = rateRange[0] > RATE_MIN || rateRange[1] < RATE_MAX;

  const hasActiveFilters =
    filters.subjects.length > 0 ||
    filters.lessonTypes.length > 0 ||
    filters.genders.length > 0 ||
    filters.ib.length > 0 ||
    recentOnly ||
    search.trim() !== '' ||
    rateActive;

  useEffect(() => {
    async function loadAllData() {
      setLoading(true);
      const { data: teachers, error } = await supabase
        .from('teachers')
        .select(TEACHER_PUBLIC_COLUMNS)
        .eq('status', 'approved')
        .eq('is_test', false);

      if (error) { console.error(error); setLoading(false); return; }

      const now = new Date().toISOString();
      const { data: premiumData } = await supabase
        .from('teacher_premium')
        .select('teacher_id, subject')
        .lte('start_date', now)
        .gte('end_date', now);

      const premiumIds = premiumData ? premiumData.map(p => p.teacher_id) : [];
      const withPremium = teachers.map(t => ({ ...t, isPremium: premiumIds.includes(t.id) }));
      // Shuffle once per visit (premium first) so the order stays put while
      // the visitor types or adjusts filters.
      const processed = [
        ...shuffle(withPremium.filter(t => t.isPremium)),
        ...shuffle(withPremium.filter(t => !t.isPremium)),
      ];

      setAllTeachers(processed);
      setFilteredTeachers(processed);

      const allSubjects = teachers.flatMap(t => t.subjects || []);
      setSubjectOptions(Array.from(new Set(allSubjects)).sort());
      setLoading(false);
    }
    loadAllData();
  }, []);

  useEffect(() => {
    if (!allTeachers.length) return;
    const query = search.trim().toLowerCase();
    let filtered = allTeachers.filter(teacher => {
      if (filters.subjects.length > 0) {
        if (!filters.subjects.every(s => teacher.subjects?.includes(s))) return false;
      }
      if (filters.lessonTypes.length > 0) {
        if (!filters.lessonTypes.every(t => teacher.lesson_type?.includes(t))) return false;
      }
      if (filters.genders.length > 0) {
        if (!filters.genders.includes(teacher.gender)) return false;
      }
      if (filters.ib.length > 0) {
        if (!filters.ib.includes(teacher.IB)) return false;
      }
      if (recentOnly && !isRecentlyUpdated(teacher)) return false;
      if (query) {
        const haystack = [
          teacher.name,
          teacher.school,
          teacher.shortintroduction,
          ...(teacher.subjects || []),
          teacher.extra_subject,
        ].filter(Boolean).join(' ').toLowerCase();
        if (!haystack.includes(query)) return false;
      }
      return true;
    });

    filtered = sortTeachers(filtered, sort);

    if (rateActive) {
      // Teachers in range first; teachers who never entered a rate stay
      // visible after them. Other rates are hidden.
      const [lo, hi] = rateRange;
      const inRange = filtered.filter(t => hasRate(t) && (lo <= RATE_MIN || t.rate >= lo) && (hi >= RATE_MAX || t.rate <= hi));
      const noRate = filtered.filter(t => !hasRate(t));
      filtered = [...inRange, ...noRate];
    }

    setFilteredTeachers(filtered);
  }, [filters, allTeachers, search, rateRange, rateActive, recentOnly, sort]);

  const filterConfigs = [
    { key: 'subjects', label: '과목', options: subjectOptions.map(subj => ({ label: subj, value: subj })) },
    { key: 'lessonTypes', label: '수업 방식', options: ['비대면', '대면'].map(v => ({ label: v, value: v })) },
    { key: 'genders', label: '성별', options: ['남', '여'].map(v => ({ label: v, value: v })) },
    { key: 'ib', label: 'IB 이수', options: [{ label: '이수', value: true }, { label: '미이수', value: false }] },
  ];

  return (
    <main className="max-w-3xl mx-auto px-4 py-4 min-h-screen">
      {/* Top CTA */}
      <div className="mb-6">
        <QuestionCta />
      </div>

      {/* Page title */}
      <div className="mb-4">
        <h1 className="text-lg sm:text-xl font-bold text-gray-900 mt-0 mb-1 leading-snug">IB 과외 선생님 찾기</h1>
        <p className="text-sm text-gray-500 m-0">과외 글 게시, 열람 비용 없이 원하는 IB 과외 선생님을 찾아보세요.</p>
      </div>

      {/* Search */}
      <div className="relative mb-3">
        <svg className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="11" cy="11" r="7" strokeWidth={2} />
          <path strokeLinecap="round" strokeWidth={2} d="M20 20l-3.5-3.5" />
        </svg>
        <Input
          type="search"
          value={search}
          onChange={e => setSearch(e.target.value)}
          placeholder="이름, 학교, 키워드로 검색"
          aria-label="선생님 검색"
          className="pl-11"
        />
      </div>

      <FilterRow>
          {filterConfigs.map(({ key, label, options }) => (
            <div key={key} className="shrink-0">
              <FilterDropdown
                label={label}
                chipLabel={filters[key].length ? `${label} (${filters[key].length})` : label}
                active={filters[key].length > 0}
                isOpen={openDropdown === key}
                onOpenChange={open => setOpenDropdown(open ? key : null)}
                onClear={() => clearCategory(key)}
                renderBody={variant => (
                  <FilterOptions
                    options={options}
                    selected={filters[key]}
                    onToggle={value => toggleFilter(key, value)}
                    scrollClass={variant === 'desktop' ? 'max-h-80' : 'max-h-[50vh]'}
                  />
                )}
              />
            </div>
          ))}

          <div className="shrink-0">
            <FilterDropdown
              label="수업료"
              chipLabel={rateActive ? `${rateRange[0]}–${rateRange[1] >= RATE_MAX ? `${RATE_MAX}+` : rateRange[1]}만원` : '수업료'}
              active={rateActive}
              isOpen={openDropdown === 'rate'}
              onOpenChange={open => setOpenDropdown(open ? 'rate' : null)}
              onClear={() => setRateRange([RATE_MIN, RATE_MAX])}
              renderBody={() => (
                <RangeSlider min={RATE_MIN} max={RATE_MAX} value={rateRange} onChange={setRateRange} format={formatRate} caption="시간당 수업료" />
              )}
            />
          </div>

          <button
            type="button"
            aria-pressed={recentOnly}
            onClick={() => setRecentOnly(prev => !prev)}
            className={chipClasses({ selected: recentOnly, soft: true, compact: true, className: 'shrink-0' })}
          >
            최근 6개월 업데이트
          </button>

          <div className="shrink-0">
            <FilterDropdown
              label="정렬"
              chipLabel={SORT_OPTIONS.find(o => o.value === sort).label}
              active={sort !== 'recommended'}
              isOpen={openDropdown === 'sort'}
              onOpenChange={open => setOpenDropdown(open ? 'sort' : null)}
              onClear={() => setSort('recommended')}
              renderBody={() => (
                <FilterOptions
                  options={SORT_OPTIONS}
                  selected={[sort]}
                  onToggle={value => { setSort(value); setOpenDropdown(null); }}
                  scrollClass="max-h-80"
                />
              )}
            />
          </div>

          {hasActiveFilters && (
            <button type="button" onClick={clearFilters} className="shrink-0 whitespace-nowrap text-sm text-gray-500 hover:text-red-500 transition-colors ml-1 pr-4 sm:pr-0">
              필터 초기화
            </button>
          )}
      </FilterRow>

      {/* Results */}
      {loading ? (
        <TeacherListSkeleton />
      ) : !filteredTeachers.length ? (
        <p className="text-center text-sm text-gray-400 mt-10">조건에 맞는 선생님이 없습니다.</p>
      ) : (
        <div>
          <div className="flex gap-4 mb-2 px-1">
            <p className="text-xs text-gray-500 m-0">총 검색된 선생님 수: {filteredTeachers.length}명</p>
            <p className="text-xs text-gray-400 m-0">지난달 조회수: {process.env.NEXT_PUBLIC_MONTHLY_VIEWS || '0'}회</p>
          </div>

          {filteredTeachers.length > 6 ? (
            <div className="flex flex-col gap-4">
              <TeacherGroup teachers={filteredTeachers.slice(0, 6)} />
              <QuestionCta />
              <TeacherGroup teachers={filteredTeachers.slice(6)} startIndex={6} />
            </div>
          ) : (
            <TeacherGroup teachers={filteredTeachers} />
          )}
        </div>
      )}
    </main>
  );
}
