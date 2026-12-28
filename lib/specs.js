// lib/specs.js
// Pure helpers for /specs: filter options, filter state and filtering.
// No Supabase or Node imports, so server and client components can both use it.
import { universityRegion } from './universities.js';

// The 대학 filter. All are regions from lib/universities.js except 'med', which
// matches the major.
export const UNIVERSITY_OPTIONS = [
  { value: 'sky', label: 'SKY' },
  { value: 'kaist', label: 'KAIST/POSTECH' },
  { value: 'skku', label: '성균관·한양대' },
  { value: 'med', label: '의대' },
  { value: 'kr', label: '국내 기타 대학' },
  { value: 'asia', label: '싱가포르·홍콩' },
  { value: 'uk', label: '영국' },
  { value: 'us', label: '미국·캐나다' },
  { value: 'au', label: '호주' },
  { value: 'etc', label: '일본·유럽·기타' },
];

export const RESULT_LABELS = { accepted: '합격', rejected: '불합격', enrolled: '진학' };

// Slider ends are open: the bottom value means "and below".
export const IB_BOUNDS = [36, 45];
export const SAT_BOUNDS = [1400, 1600];

export const EMPTY_FILTERS = {
  q: '',
  uni: [],
  result: [],
  year: [],
  curriculum: [],
  ib: IB_BOUNDS,
  sat: SAT_BOUNDS,
};

// Medicine only (의예과, 의학과, pre-med, MD/MBBS). Dentistry, veterinary, Korean
// medicine and biomedical majors are not 의대.
const NOT_MEDICINE = /한의|치의|수의|생명의학|암생의학|분자의학/;
const MEDICINE = /의예|의학|Pre-?Med|MBBS|MBChB|BMedSc|(?<![A-Za-z])MD(?![A-Za-z])|^Medicine\b/i;

export function isMedicalMajor(major) {
  return !!major && !NOT_MEDICINE.test(major) && MEDICINE.test(major);
}

// Several choices widen the result: a record matching any of them passes.
function matchesUniversity(record, choices) {
  return choices.some(c => (c === 'med' ? isMedicalMajor(record.major) : universityRegion(record.university) === c));
}

export function isRangeActive(range, bounds) {
  return range[0] > bounds[0] || range[1] < bounds[1];
}

// An active range only passes records that have the value.
function inRange(value, range, bounds) {
  if (!isRangeActive(range, bounds)) return true;
  if (value == null) return false;
  return (range[0] <= bounds[0] || value >= range[0]) && (range[1] >= bounds[1] || value <= range[1]);
}

export function admissionYear(record) {
  return (record.admission_year || '').slice(0, 4);
}

export function filterRecords(records, f) {
  const q = f.q.trim().toLowerCase();
  return records.filter(r => {
    if (q && !`${r.university} ${r.major || ''}`.toLowerCase().includes(q)) return false;
    if (f.uni.length && !matchesUniversity(r, f.uni)) return false;
    if (f.result.length && !f.result.includes(r.result)) return false;
    if (f.year.length && !f.year.includes(admissionYear(r))) return false;
    if (f.curriculum.length && !f.curriculum.includes(r.curriculum)) return false;
    return inRange(r.ib_total, f.ib, IB_BOUNDS) && inRange(r.sat_total, f.sat, SAT_BOUNDS);
  });
}

// Distinct admission start years present in the data, newest first.
export function yearOptions(records) {
  return [...new Set(records.map(admissionYear).filter(Boolean))].sort().reverse();
}

export function curriculumOptions(records) {
  return [...new Set(records.map(r => r.curriculum).filter(Boolean))].sort();
}

export function hasActiveFilters(f) {
  return (
    f.q.trim() !== '' ||
    [f.uni, f.result, f.year, f.curriculum].some(list => list.length > 0) ||
    isRangeActive(f.ib, IB_BOUNDS) ||
    isRangeActive(f.sat, SAT_BOUNDS)
  );
}
