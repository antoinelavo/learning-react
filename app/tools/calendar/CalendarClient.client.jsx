'use client';

import { useEffect, useMemo, useState } from 'react';
import { ChevronLeftIcon, ChevronRightIcon } from '@heroicons/react/24/outline';
import { Badge, Button, Card, Chip } from '@/components/ui';
import { EVENT_CATEGORIES, EXAM_EVENTS } from '@/data/exam-events';
import {
  eventCountdown,
  eventEnd,
  formatEventDate,
  googleCalendarUrl,
  kstToday,
  readSelectedEventId,
  resolveTargetEvent,
  upcomingEvents,
  writeSelectedEventId,
} from '@/lib/examCalendar';

const CATEGORY_COLOR = { IB: 'blue', SAT: 'orange' };
const CATEGORY_LABEL = Object.fromEntries(EVENT_CATEGORIES.map((c) => [c.value, c.label]));
const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];
const pad = (n) => String(n).padStart(2, '0');

function monthLabel(ym) {
  const [y, m] = ym.split('-');
  return `${y}년 ${Number(m)}월`;
}

function addMonths(ym, delta) {
  const [y, m] = ym.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}`;
}

// One month grid. Days inside an IB range are tinted blue (the whole of a
// multi-week range is highlighted), SAT dates are tinted orange.
function MonthGrid({ ym, events, today }) {
  const [y, m] = ym.split('-').map(Number);
  const first = new Date(Date.UTC(y, m - 1, 1)).getUTCDay();
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const cells = [...Array(first).fill(null), ...Array.from({ length: days }, (_, i) => i + 1)];

  const classify = (date) => {
    let ib = false;
    let sat = false;
    for (const e of events) {
      if (date < e.start || date > eventEnd(e)) continue;
      if (e.category === 'IB') ib = true;
      if (e.category === 'SAT') sat = true;
    }
    return { ib, sat };
  };

  return (
    <div className="grid grid-cols-7 gap-1 text-center text-sm" role="img" aria-label={`${monthLabel(ym)} 달력`}>
      {WEEKDAYS.map((d) => (
        <div key={d} className="text-xs text-gray-400 py-1">{d}</div>
      ))}
      {cells.map((d, i) => {
        if (d == null) return <div key={`e${i}`} />;
        const date = `${ym}-${pad(d)}`;
        const { ib, sat } = classify(date);
        return (
          <div
            key={date}
            className={[
              'rounded-md py-2',
              ib ? 'bg-blue-100 text-blue-800 font-semibold' : sat ? 'bg-orange-100 text-orange-800 font-semibold' : 'text-gray-600',
              ib && sat ? 'ring-2 ring-orange-400' : '',
              date === today ? 'outline outline-2 outline-gray-800' : '',
            ].join(' ')}
          >
            {d}
          </div>
        );
      })}
    </div>
  );
}

export default function CalendarClient({ initialToday }) {
  const [today, setToday] = useState(initialToday);
  const [filter, setFilter] = useState('ALL');
  const [selectedId, setSelectedId] = useState(null);
  const [viewYm, setViewYm] = useState(() => (resolveTargetEvent(null, initialToday)?.start || initialToday).slice(0, 7));

  useEffect(() => {
    const t = kstToday();
    const saved = readSelectedEventId();
    setToday(t);
    setSelectedId(saved);
    setViewYm((resolveTargetEvent(saved, t)?.start || t).slice(0, 7));
  }, []);

  const target = resolveTargetEvent(selectedId, today);
  const upcoming = useMemo(() => upcomingEvents(today), [today]);
  const filtered = useMemo(
    () => upcoming.filter((e) => filter === 'ALL' || e.category === filter),
    [upcoming, filter]
  );

  // Months from this month to the last month that has an event.
  const minYm = today.slice(0, 7);
  const lastEvent = EXAM_EVENTS.reduce((max, e) => (eventEnd(e) > max ? eventEnd(e) : max), today);
  const maxYm = lastEvent.slice(0, 7);

  const monthStart = `${viewYm}-01`;
  const monthEnd = `${viewYm}-31`;
  const monthEvents = filtered.filter((e) => e.start <= monthEnd && eventEnd(e) >= monthStart);

  const chooseTarget = (id) => {
    setSelectedId(id);
    writeSelectedEventId(id);
  };

  return (
    <div className="max-w-3xl mx-auto px-4 py-4">
      <h1 className="text-2xl font-bold mb-1">IB·SAT 시험 일정</h1>
      <p className="text-sm text-gray-600 mb-4">
        IB와 SAT 일정을 한곳에서 확인하세요. 모든 일정에 공식 출처와 확인일이 있습니다.
      </p>

      {target && (
        <Card padding="sm" className="mb-4 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs text-gray-500 m-0">내 D-day</p>
            <p className="font-semibold m-0 truncate">{target.title}</p>
          </div>
          <span className="text-2xl font-bold text-blue-600 shrink-0">{eventCountdown(target, today)}</span>
        </Card>
      )}

      <div className="flex flex-wrap gap-2 mb-4" role="group" aria-label="일정 종류">
        <Chip selected={filter === 'ALL'} onClick={() => setFilter('ALL')}>전체</Chip>
        {EVENT_CATEGORIES.map((c) => (
          <Chip key={c.value} selected={filter === c.value} onClick={() => setFilter(c.value)}>
            {c.label}
          </Chip>
        ))}
      </div>

      <Card padding="sm" className="mb-4">
        <div className="flex items-center justify-between mb-3">
          <Button
            variant="ghost"
            size="sm"
            aria-label="이전 달"
            disabled={viewYm <= minYm}
            onClick={() => setViewYm(addMonths(viewYm, -1))}
          >
            <ChevronLeftIcon className="w-5 h-5" />
          </Button>
          <h2 className="text-base font-bold m-0">{monthLabel(viewYm)}</h2>
          <Button
            variant="ghost"
            size="sm"
            aria-label="다음 달"
            disabled={viewYm >= maxYm}
            onClick={() => setViewYm(addMonths(viewYm, 1))}
          >
            <ChevronRightIcon className="w-5 h-5" />
          </Button>
        </div>
        <MonthGrid ym={viewYm} events={monthEvents} today={today} />
      </Card>

      {monthEvents.length === 0 ? (
        <Card padding="sm" className="text-center text-gray-600">이 달에는 일정이 없습니다.</Card>
      ) : (
        <ul className="space-y-3 list-none p-0 m-0">
          {monthEvents.map((e) => {
            const isTarget = target?.id === e.id;
            return (
              <li key={e.id}>
                <Card padding="sm">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 mb-1">
                        <Badge color={CATEGORY_COLOR[e.category]}>{CATEGORY_LABEL[e.category]}</Badge>
                        {isTarget && <Badge color="gray">내 D-day</Badge>}
                      </div>
                      <p className="font-semibold m-0">{e.title}</p>
                      <p className="text-sm text-gray-600 m-0 mt-0.5">{formatEventDate(e)}</p>
                      {e.note && <p className="text-xs text-gray-500 m-0 mt-1">{e.note}</p>}
                    </div>
                    <span className="text-lg font-bold text-blue-600 shrink-0">{eventCountdown(e, today)}</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 mt-3">
                    <Button href={googleCalendarUrl(e)} external target="_blank" rel="noopener noreferrer" variant="secondary" size="sm">
                      Google 캘린더에 추가
                    </Button>
                    {!isTarget && (
                      <Button variant="tinted" size="sm" onClick={() => chooseTarget(e.id)}>
                        D-day로 설정
                      </Button>
                    )}
                    <a
                      href={e.sourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs text-gray-500 underline ml-auto"
                    >
                      출처 · {e.lastVerified} 확인
                    </a>
                  </div>
                </Card>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
