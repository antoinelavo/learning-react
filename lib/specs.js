// lib/specs.js
// Pure helpers for /specs: university groups, filter state and filtering.
// No Supabase or Node imports, so server and client components can both use it.

export const UNIVERSITY_GROUPS = [
  { key: 'sky', label: 'SKY', test: u => /서울대|연세|고려대/.test(u) },
  { key: 'kaist', label: 'KAIST/POSTECH', test: u => /KAIST|POSTECH/.test(u) },
  { key: 'skku', label: '성균관·한양대', test: u => /성균관|한양대/.test(u) },
  { key: 'asia', label: '싱가포르·홍콩', test: u => /싱가포르|난양|홍콩/.test(u) },
  { key: 'uk', label: '영국', test: u => /케임브리지|옥스퍼드|임페리얼|UCL|킹스칼리지|LSE|에딘버러|맨체스터|워릭/.test(u) },
  { key: 'us', label: '미국·캐나다', test: u => /NYU|뉴욕대|코넬|카네기|남가주|UC |펜실베이니아|예일|하버드|MIT|노트르담|케이스웨스턴|조지아|토론토|맥길/.test(u) },
];

export const RESULT_LABELS = { accepted: '합격', rejected: '불합격', enrolled: '진학' };

export const EMPTY_FILTERS = {
  q: '',
  group: '',
  result: '',
  curriculum: '',
  year: '',
  satMin: '',
  satMax: '',
  ibMin: '',
  ibMax: '',
};

function num(v) {
  if (v === '' || v == null) return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

// A record passes a range filter only if it has the value. Empty values never match.
function inRange(value, min, max) {
  const lo = num(min);
  const hi = num(max);
  if (lo === null && hi === null) return true;
  if (value == null) return false;
  return (lo === null || value >= lo) && (hi === null || value <= hi);
}

export function filterRecords(records, f) {
  const q = (f.q || '').trim().toLowerCase();
  const group = UNIVERSITY_GROUPS.find(g => g.key === f.group);
  return records.filter(r => {
    if (q && !`${r.university} ${r.major || ''}`.toLowerCase().includes(q)) return false;
    if (group && !group.test(r.university)) return false;
    if (f.result && r.result !== f.result) return false;
    if (f.curriculum && r.curriculum !== f.curriculum) return false;
    if (f.year && !(r.admission_year || '').startsWith(f.year)) return false;
    if (!inRange(r.sat_total, f.satMin, f.satMax)) return false;
    if (!inRange(r.ib_total, f.ibMin, f.ibMax)) return false;
    return true;
  });
}

// Distinct admission start years present in the data, newest first.
export function yearOptions(records) {
  const years = new Set(records.map(r => (r.admission_year || '').slice(0, 4)).filter(Boolean));
  return [...years].sort().reverse();
}

export function activeFilterCount(f) {
  return Object.keys(EMPTY_FILTERS).filter(k => (f[k] || '') !== '').length;
}
