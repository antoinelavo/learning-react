// Filter and sort rules for the /find teacher list. They only use public
// `teachers` columns (see lib/teacherColumns.js).

// `school` is free text, so each university is matched by the spellings people
// type. 남서울대 is a different school from 서울대.
export const UNIVERSITY_OPTIONS = [
  { label: '서울대', value: 'snu', pattern: /(^|[^남])서울대|seoul national|\bSNU\b/i },
  { label: '연세대', value: 'yonsei', pattern: /연세|yonsei/i },
  { label: '고려대', value: 'korea', pattern: /고려대|korea university/i },
  { label: 'KAIST', value: 'kaist', pattern: /kaist|카이스트|한국과학기술원/i },
];

// True when the school matches any of the selected universities.
export function matchesUniversity(teacher, selected) {
  const school = teacher.school || '';
  return UNIVERSITY_OPTIONS.some(o => selected.includes(o.value) && o.pattern.test(school));
}

// last_updated can be empty or older than created_date, so take the later one.
function updatedTime(teacher) {
  return Math.max(Date.parse(teacher.last_updated) || 0, Date.parse(teacher.created_date) || 0);
}

export function isRecentlyUpdated(teacher, months = 6) {
  const cutoff = new Date();
  cutoff.setMonth(cutoff.getMonth() - months);
  return updatedTime(teacher) >= cutoff.getTime();
}

export function hasRate(teacher) {
  return typeof teacher.rate === 'number' && teacher.rate > 0;
}

export const SORT_OPTIONS = [
  { label: '추천순', value: 'recommended' },
  { label: '수업료 낮은순', value: 'rateAsc' },
  { label: '수업료 높은순', value: 'rateDesc' },
  { label: '최근 업데이트순', value: 'updated' },
];

// Teachers without a rate go last in both rate orders.
function compareRate(a, b, direction) {
  if (!hasRate(a) || !hasRate(b)) return Number(hasRate(b)) - Number(hasRate(a));
  return (a.rate - b.rate) * direction;
}

const COMPARATORS = {
  rateAsc: (a, b) => compareRate(a, b, 1),
  rateDesc: (a, b) => compareRate(a, b, -1),
  updated: (a, b) => updatedTime(b) - updatedTime(a),
};

// Premium (추천) teachers stay above the rest in every order. 'recommended'
// keeps the incoming order.
export function sortTeachers(teachers, sort) {
  const compare = COMPARATORS[sort];
  if (!compare) return teachers;
  return [...teachers].sort((a, b) => Number(b.isPremium) - Number(a.isPremium) || compare(a, b));
}
