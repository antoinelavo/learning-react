// Filter and sort rules for the /find teacher list. They only use public
// `teachers` columns (see lib/teacherColumns.js).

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
