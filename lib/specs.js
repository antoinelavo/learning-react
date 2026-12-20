// lib/specs.js
// Pure helpers for the /specs page. It only re-displays text teachers already
// published on their own profile: nothing here rewrites or invents content.

export const SPEC_GROUPS = [
  { key: 'sky', label: 'SKY', keywords: ['서울대', '연세대', '고려대'] },
  { key: 'kaist', label: 'KAIST/POSTECH', keywords: ['KAIST', '카이스트', 'POSTECH', '포스텍'] },
  { key: 'skku', label: '성균관·한양대', keywords: ['성균관', '한양대'] },
  { key: 'med', label: '의약학 계열', keywords: ['의대', '약대', '치대', '의과대', '의학전문', '한의대', '수의대'] },
];

const IB_SCORE = /\bIB[^\n\d]{0,12}(?:[2-4]\d)(?!\d)/i;
const SAT_SCORE = /\bSAT[^\n\d]{0,12}1[2-6]\d{2}(?!\d)/i;
// A school keyword in free text only counts on a line that says the teacher
// was admitted to / attends / graduated from it ("의대 준비 학생 지도" doesn't).
const ADMISSION_WORDS = /합격|재학|졸업|입학|출신|전공|편입|재직|수료/;

function allKeywords() {
  return SPEC_GROUPS.flatMap(g => g.keywords);
}

function textOf(teacher) {
  return [teacher.shortintroduction, teacher.longintroduction, teacher.experience]
    .filter(Boolean)
    .join('\n');
}

function lineHasSchool(line, keywords) {
  const lower = line.toLowerCase();
  return keywords.some(k => lower.includes(k.toLowerCase()));
}

// Which filter groups a teacher matches: the school field always counts, other
// text only on lines that state admission or enrollment.
export function specGroupsFor(teacher) {
  const lines = textOf(teacher).split(/\n+/).filter(l => ADMISSION_WORDS.test(l));
  if (teacher.school) lines.push(teacher.school);
  return SPEC_GROUPS.filter(g => lines.some(l => lineHasSchool(l, g.keywords))).map(g => g.key);
}

// A teacher appears when their profile text mentions an IB or SAT score, a
// Korean university from the lists above, or a medical-type school.
export function hasAdmissionDetails(teacher) {
  const text = textOf(teacher);
  if (IB_SCORE.test(text) || SAT_SCORE.test(text)) return true;
  return specGroupsFor(teacher).length > 0;
}

// The lines of existing profile text that carry the details, cut to `max`
// characters. Truncation only; the wording is the teacher's own.
export function specExcerpt(teacher, max = 160) {
  const lines = [teacher.longintroduction, teacher.experience]
    .filter(Boolean)
    .flatMap(t => String(t).split(/\n+/))
    .map(l => l.trim())
    .filter(Boolean);
  const keywords = allKeywords();
  const hit = lines.filter(
    l => IB_SCORE.test(l) || SAT_SCORE.test(l) || (ADMISSION_WORDS.test(l) && lineHasSchool(l, keywords))
  );
  const chars = Array.from(hit.join(' '));
  if (chars.length <= max) return chars.join('');
  return `${chars.slice(0, max).join('').trimEnd()}…`;
}

// Teachers to show, minus opted-out ids, each with its group keys and excerpt.
export function buildSpecCards(teachers, excludedIds = []) {
  const excluded = new Set(excludedIds);
  return (teachers || [])
    .filter(t => t.name?.trim() && !excluded.has(t.id) && hasAdmissionDetails(t))
    .map(t => ({
      id: t.id,
      name: t.name,
      school: t.school || '',
      shortintroduction: t.shortintroduction || '',
      profile_picture: t.profile_picture || null,
      groups: specGroupsFor(t),
      excerpt: specExcerpt(t),
    }));
}
