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

const IB_ASSESSMENT = 'https://www.ibo.org/programmes/diploma-programme/assessment-and-exams/';
const COLLEGE_BOARD = 'https://satsuite.collegeboard.org/sat/dates-deadlines';

const SAT_REG_NOTE = '미국 동부 시간 밤 11시 59분 마감 (한국 시간 다음 날 낮).';
const SAT_LATE_NOTE = `변경·취소·추가 등록 마감입니다. 추가 등록은 별도 수수료가 있습니다. ${SAT_REG_NOTE}`;

export const EXAM_EVENTS = [
  // --- IB ---------------------------------------------------------------
  // The IB has not published these schedules yet, so each session shows the
  // whole month and the D-day counts down to the 1st. Replace them with the
  // official session dates once the IB publishes them.
  {
    id: 'ib-2027-05',
    category: 'IB',
    title: 'IB Final Exams (2027년 5월)',
    start: '2027-05-01',
    end: '2027-05-31',
    note: '1일 기준 D-day입니다. 과목별 정확한 날짜는 IB 공식 일정이 나오면 업데이트됩니다.',
    sourceUrl: IB_ASSESSMENT,
    lastVerified: '2026-11-30',
  },
  {
    id: 'ib-2027-11',
    category: 'IB',
    title: 'IB Final Exams (2027년 11월)',
    start: '2027-11-01',
    end: '2027-11-30',
    note: '1일 기준 D-day입니다. 과목별 정확한 날짜는 IB 공식 일정이 나오면 업데이트됩니다.',
    sourceUrl: IB_ASSESSMENT,
    lastVerified: '2026-11-30',
  },
  {
    id: 'ib-2028-05',
    category: 'IB',
    title: 'IB Final Exams (2028년 5월)',
    start: '2028-05-01',
    end: '2028-05-31',
    note: '1일 기준 D-day입니다. 과목별 정확한 날짜는 IB 공식 일정이 나오면 업데이트됩니다.',
    sourceUrl: IB_ASSESSMENT,
    lastVerified: '2026-11-30',
  },
  {
    id: 'ib-2028-11',
    category: 'IB',
    title: 'IB Final Exams (2028년 11월)',
    start: '2028-11-01',
    end: '2028-11-30',
    note: '1일 기준 D-day입니다. 과목별 정확한 날짜는 IB 공식 일정이 나오면 업데이트됩니다.',
    sourceUrl: IB_ASSESSMENT,
    lastVerified: '2026-11-30',
  },

  // --- SAT (College Board) ---------------------------------------------
  {
    id: 'sat-2026-12-05',
    category: 'SAT',
    title: 'SAT 12월 시험',
    start: '2026-12-05',
    sourceUrl: COLLEGE_BOARD,
    lastVerified: '2026-11-30',
  },
  {
    id: 'sat-2027-02-reg',
    category: 'SAT',
    title: 'SAT 3월 시험 등록 마감',
    start: '2027-02-19',
    note: SAT_REG_NOTE,
    sourceUrl: COLLEGE_BOARD,
    lastVerified: '2026-11-30',
  },
  {
    id: 'sat-2027-02-late',
    category: 'SAT',
    title: 'SAT 3월 시험 추가 등록 마감',
    start: '2027-02-23',
    note: SAT_LATE_NOTE,
    sourceUrl: COLLEGE_BOARD,
    lastVerified: '2026-11-30',
  },
  {
    id: 'sat-2027-03-06',
    category: 'SAT',
    title: 'SAT 3월 시험',
    start: '2027-03-06',
    sourceUrl: COLLEGE_BOARD,
    lastVerified: '2026-11-30',
  },
  {
    id: 'sat-2027-04-reg',
    category: 'SAT',
    title: 'SAT 5월 시험 등록 마감',
    start: '2027-04-16',
    note: SAT_REG_NOTE,
    sourceUrl: COLLEGE_BOARD,
    lastVerified: '2026-11-30',
  },
  {
    id: 'sat-2027-04-late',
    category: 'SAT',
    title: 'SAT 5월 시험 추가 등록 마감',
    start: '2027-04-20',
    note: SAT_LATE_NOTE,
    sourceUrl: COLLEGE_BOARD,
    lastVerified: '2026-11-30',
  },
  {
    id: 'sat-2027-05-01',
    category: 'SAT',
    title: 'SAT 5월 시험',
    start: '2027-05-01',
    sourceUrl: COLLEGE_BOARD,
    lastVerified: '2026-11-30',
  },
  {
    id: 'sat-2027-05-reg',
    category: 'SAT',
    title: 'SAT 6월 시험 등록 마감',
    start: '2027-05-21',
    note: SAT_REG_NOTE,
    sourceUrl: COLLEGE_BOARD,
    lastVerified: '2026-11-30',
  },
  {
    id: 'sat-2027-05-late',
    category: 'SAT',
    title: 'SAT 6월 시험 추가 등록 마감',
    start: '2027-05-25',
    note: SAT_LATE_NOTE,
    sourceUrl: COLLEGE_BOARD,
    lastVerified: '2026-11-30',
  },
  {
    id: 'sat-2027-06-05',
    category: 'SAT',
    title: 'SAT 6월 시험',
    start: '2027-06-05',
    sourceUrl: COLLEGE_BOARD,
    lastVerified: '2026-11-30',
  },
];
