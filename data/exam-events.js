// IB and SAT dates shown on /tools/calendar and the student dashboard.
//
// Every entry needs a `sourceUrl` (official source) and `lastVerified`
// (YYYY-MM-DD). Only add a date that was read from the official source;
// leave it out when it cannot be confirmed.
//
// Fields:
//   id        stable id (also stored in the browser as the D-day target)
//   category  'SAT' | 'IB'
//   title     Korean title
//   start/end YYYY-MM-DD (end is optional, inclusive)
//   note      optional Korean note

export const EVENT_CATEGORIES = [
  { value: 'IB', label: 'IB' },
  { value: 'SAT', label: 'SAT' },
];

const COLLEGE_BOARD = 'https://satsuite.collegeboard.org/sat/dates-deadlines';

const SAT_REG_NOTE = '마감은 미국 동부 시간 밤 11시 59분 기준이라 한국 시간으로는 다음 날 낮입니다.';

export const EXAM_EVENTS = [
  // --- IB ---------------------------------------------------------------
  // The IB has not published the May 2027 schedule yet, so the whole month is
  // shown and the D-day counts down to 1 May. Replace this with the official
  // session dates once the IB publishes them.
  {
    id: 'ib-2027-05',
    category: 'IB',
    title: 'IB 5월 시험 세션',
    start: '2027-05-01',
    end: '2027-05-31',
    note: '5월 1일을 기준으로 D-day를 계산합니다. 과목별 정확한 시험 날짜는 IB 공식 일정이 나오면 업데이트되며, 그 전에는 학교 IB 코디네이터에게 확인하세요.',
    sourceUrl: 'https://www.ibo.org/programmes/diploma-programme/assessment-and-exams/',
    lastVerified: '2026-11-28',
  },

  // --- SAT (College Board) ---------------------------------------------
  {
    id: 'sat-2027-02-reg',
    category: 'SAT',
    title: 'SAT 3월 시험 등록 마감',
    start: '2027-02-19',
    note: SAT_REG_NOTE,
    sourceUrl: COLLEGE_BOARD,
    lastVerified: '2026-11-28',
  },
  {
    id: 'sat-2027-03-06',
    category: 'SAT',
    title: 'SAT 3월 시험',
    start: '2027-03-06',
    sourceUrl: COLLEGE_BOARD,
    lastVerified: '2026-11-28',
  },
  {
    id: 'sat-2027-04-reg',
    category: 'SAT',
    title: 'SAT 5월 시험 등록 마감',
    start: '2027-04-16',
    note: SAT_REG_NOTE,
    sourceUrl: COLLEGE_BOARD,
    lastVerified: '2026-11-28',
  },
  {
    id: 'sat-2027-05-01',
    category: 'SAT',
    title: 'SAT 5월 시험',
    start: '2027-05-01',
    sourceUrl: COLLEGE_BOARD,
    lastVerified: '2026-11-28',
  },
  {
    id: 'sat-2027-05-reg',
    category: 'SAT',
    title: 'SAT 6월 시험 등록 마감',
    start: '2027-05-21',
    note: SAT_REG_NOTE,
    sourceUrl: COLLEGE_BOARD,
    lastVerified: '2026-11-28',
  },
  {
    id: 'sat-2027-06-05',
    category: 'SAT',
    title: 'SAT 6월 시험',
    start: '2027-06-05',
    sourceUrl: COLLEGE_BOARD,
    lastVerified: '2026-11-28',
  },
];
