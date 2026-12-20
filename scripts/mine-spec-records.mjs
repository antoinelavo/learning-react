// Proposes anonymous admission records for /specs from public teacher profile text.
// Read-only: it never writes to the database. It writes a CSV for the owner to review
// (column "approve": y / n); only approved rows are ever loaded.
//
//   NODE_USE_ENV_PROXY=1 node scripts/mine-spec-records.mjs <out.csv>
//
// Reads NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_ANON_KEY from the environment
// or .env.local. Keep the CSV out of git: it holds teacher ids.
import fs from 'node:fs';
import { createClient } from '@supabase/supabase-js';

const OUT = process.argv[2];
if (!OUT) {
  console.error('usage: node scripts/mine-spec-records.mjs <out.csv>');
  process.exit(1);
}

function envFromFile() {
  try {
    return Object.fromEntries(
      fs.readFileSync('.env.local', 'utf8').split('\n').filter(l => l.includes('=') && !l.startsWith('#'))
        .map(l => [l.slice(0, l.indexOf('=')).trim(), l.slice(l.indexOf('=') + 1).trim().replace(/^"|"$/g, '')])
    );
  } catch { return {}; }
}
const fileEnv = envFromFile();
const url = process.env.NEXT_PUBLIC_SUPABASE_URL || fileEnv.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || fileEnv.NEXT_PUBLIC_SUPABASE_ANON_KEY;
if (!url || !key) { console.error('Missing Supabase env'); process.exit(1); }

// [display name, pattern]. Order matters: the first pattern that matches wins for a given span.
const UNIS = [
  ['KAIST', /KAIST|카이스트|한국과학기술원/i],
  ['POSTECH', /POSTECH|포스텍|포항공대/i],
  ['서울대학교', /서울대(?!병원)|\bSNU\b/],
  ['연세대학교', /연세대|Yonsei/i],
  ['고려대학교', /고려대|Korea University/i],
  ['성균관대학교', /성균관/],
  ['한양대학교', /한양대/],
  ['중앙대학교', /중앙대/],
  ['경희대학교', /경희대/],
  ['이화여자대학교', /이화여/],
  ['서강대학교', /서강대/],
  ['동국대학교', /동국대/],
  ['가톨릭대학교', /가톨릭/],
  ['순천향대학교', /순천향/],
  ['인제대학교', /인제대/],
  ['건양대학교', /건양대/],
  ['홍콩과학기술대학교(HKUST)', /HKUST|홍콩과학기술/i],
  ['홍콩대학교(HKU)', /HKU\b|홍콩대/i],
  ['싱가포르국립대학교(NUS)', /\bNUS\b|싱가[포폴]르?\s*국립|National University of Singapore/i],
  ['난양공과대학교(NTU)', /\bNTU\b|난양|Nanyang/i],
  ['케임브리지대학교', /Cambridge|케임브리지/i],
  ['옥스퍼드대학교', /Oxford|옥스[포퍼]드/i],
  ['임페리얼 칼리지 런던', /Imperial|임페리얼/i],
  ['UCL', /\bUCL\b|University College London|유씨엘/i],
  ["킹스칼리지 런던(KCL)", /\bKCL\b|King'?s College|킹스칼리지/i],
  ['LSE', /\bLSE\b|London School of Economics/i],
  ['에딘버러대학교', /Edinburgh|에딘버러/i],
  ['맨체스터대학교', /Manchester|맨체스터|\bUoM\b/i],
  ['워릭대학교', /Warwick|Wawirk|워릭/i],
  ['토론토대학교', /Toronto|토론토/i],
  ['맥길대학교', /McGill|맥길/i],
  ['뉴욕대학교(NYU)', /\bNYU\b|뉴욕대/i],
  ['코넬대학교', /Cornell|코넬/i],
  ['카네기멜런대학교', /Carnegie|\bCMU\b|카네기/i],
  ['남가주대학교(USC)', /\bUSC\b|Southern California/i],
  ['UC 버클리', /Berkeley|버클리/i],
  ['UC 샌디에이고', /UCSD|San Diego/i],
  ['UC 어바인', /Irvine/i],
  ['펜실베이니아대학교', /UPenn|Upenn|Pennsylvania|펜실베/i],
  ['예일대학교', /Yale|예일/i],
  ['하버드대학교', /Harvard|하버드/i],
  ['MIT', /\bMIT\b/],
  ['노트르담대학교', /Notre Dame/i],
  ['케이스웨스턴리저브대학교', /Case Western|케이스\s*웨스턴/i],
  ['조지아공과대학교', /Georgia (Tech|Institute)|조지아\s*공대/i],
  ['시앙스포(파리정치대학)', /시앙스포|Sciences Po|파리 정치대학/i],
  ['뮌헨공과대학교', /뮌헨공대|\bTUM\b/],
  ['로잔연방공과대학교(EPFL)', /EPFL|로잔연방/i],
  ['시드니대학교', /시드니\s*대|University of Sydney/i],
  ['모나시대학교', /Monash/i],
  ['그리피스대학교', /Griffith/i],
  ['웨스턴시드니대학교', /Western Sydney|웨스턴\s*시드니/i],
  ['도호쿠대학교', /Tohoku/i],
];

const ENT = { '&nbsp;': ' ', '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'" };
function stripHtml(html) {
  return String(html || '')
    .replace(/<\/(p|li|h\d|div)>|<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&(nbsp|amp|lt|gt|quot|#39);/g, m => ENT[m])
    .replace(/\u200b/g, '')
    .split('\n').map(s => s.replace(/\s+/g, ' ').trim()).filter(Boolean);
}

function findUnis(text) {
  const hits = [];
  for (const [name, re] of UNIS) {
    const m = re.exec(text);
    if (m) hits.push({ name, index: m.index, len: m[0].length });
  }
  return hits.sort((a, b) => a.index - b.index);
}

const IB_MIN = 24, IB_MAX = 45;
function ibFrom(line) {
  let m = /final[^\d\n]{0,10}(\d{2})(?!\d)/i.exec(line);
  if (m && +m[1] >= IB_MIN && +m[1] <= IB_MAX) return { v: +m[1], predicted: false };
  m = /\b(\d{2})\s*\/\s*45\b/.exec(line);
  if (m && +m[1] >= IB_MIN && +m[1] <= IB_MAX) return { v: +m[1], predicted: /predict/i.test(line) };
  m = /\bIB[^\d\n]{0,25}?\b(\d{2})\s*점/i.exec(line);
  if (m && +m[1] >= IB_MIN && +m[1] <= IB_MAX) return { v: +m[1], predicted: /predict/i.test(line) };
  m = /\bIB[^\d\n]{0,12}\b(\d{2})(?![\d/])/i.exec(line);
  if (m && +m[1] >= IB_MIN && +m[1] <= IB_MAX) return { v: +m[1], predicted: /predict/i.test(line) };
  return null;
}
function satFrom(line) {
  const m = /\bSAT\b[^\d\n]{0,15}(1[2-6]\d{2})(?!\d)/i.exec(line);
  return m && +m[1] <= 1600 ? +m[1] : null;
}
function yearFrom(line) {
  let m = /\b[MN](2\d)\b/.exec(line);
  if (m) return 2000 + +m[1];
  m = /(20\d{2})\s*(?:년\s*)?(?:5월|11월|May|Nov|November)/i.exec(line) || /(?:May|Nov|November)\s*(20\d{2})/i.exec(line);
  if (m) return +m[1];
  m = /Class of (20\d{2})/i.exec(line);
  return m ? +m[1] : null;
}

const STUDENT_WORDS = /학생|제자|수강|지도한|입학시|합격시|합격률|합격자|사례|후기|수업|과외|담당|컨설팅|명\s*(?:이상|합격)/;
const SECRET = /카카오|kakao|@|https?:|연락|문의|010-|\d{3}-\d{3,4}-\d{4}/i;
function sentenceWith(line, re) {
  const parts = line.split(/(?<=[.!?。])\s+|\s*[|•·]\s*/).filter(Boolean);
  return (parts.find(p => re.test(p)) || line).slice(0, 220);
}

function csv(v) { const s = v == null ? '' : String(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; }

const supabase = createClient(url, key);
const { data, error } = await supabase
  .from('teachers')
  .select('id, name, school, shortintroduction, longintroduction, experience')
  .eq('status', 'approved').eq('is_test', false).order('id');
if (error) { console.error(error); process.exit(1); }

const rows = [];
let noUni = 0;
for (const t of data) {
  const nameBits = (t.name || '').split(/\s+/).filter(w => w.length >= 2);
  const lines = ['shortintroduction', 'longintroduction', 'experience'].flatMap(f => stripHtml(t[f]).map(l => ({ f, l })));
  const school = stripHtml(t.school).join(' ');

  // Scores: first line carrying one.
  let ib = null, ibLine = '', sat = null, satLine = '', year = null;
  for (const { l } of lines) {
    if (!ib) { const r = ibFrom(l); if (r) { ib = r; ibLine = l; } }
    if (!sat) { const r = satFrom(l); if (r) { sat = r; satLine = l; } }
    if (!year) year = yearFrom(l);
  }

  const schoolUnis = findUnis(school);
  const flagsBase = [];
  const usedUnis = new Set();

  function detailFor(line, re) {
    if (!line) return { text: '', flag: '' };
    const s = sentenceWith(line, re);
    let flag = '';
    if (SECRET.test(s)) flag = 'detail-has-contact';
    if (nameBits.some(n => s.includes(n))) flag = 'detail-has-name';
    return { text: flag ? '' : s, flag };
  }

  if (schoolUnis.length) {
    const u = schoolUnis[0];
    usedUnis.add(u.name);
    const major = school.slice(u.index + u.len).replace(/^(?:학교|대학교|대학|대|University|\(NUS\)|\(HKU\)|\s)+/i, '')
      .replace(/^[\s/|,·\-–]+/, '').replace(/\s*(재학|졸업|입학 예정|재학중|재학 중).*$/, '').slice(0, 40).trim();
    const majorClean = schoolUnis.length === 1 ? major : '';
    const d = ibLine ? detailFor(ibLine, /IB|\d{2}\s*\/\s*45/i) : satLine ? detailFor(satLine, /SAT/i) : { text: '', flag: '' };
    const flags = [...flagsBase];
    if (d.flag) flags.push(d.flag);
    if (ib?.predicted) flags.push('ib-predicted-only');
    if (schoolUnis.length > 1) flags.push('multi-uni-in-school');
    if (year) flags.push('year-inferred-from-exam');
    rows.push({
      teacher_id: t.id, university: u.name, major: majorClean, result: 'enrolled',
      admission_year: year ? `${year}/${year + 1}` : '', curriculum: ib ? 'IB' : sat ? 'SAT' : '',
      ib_total: ib?.v ?? '', sat_total: sat ?? '', detail: d.text, source: ibLine ? 'bio-line' : satLine ? 'bio-line' : 'school-field', flags: flags.join(' '),
    });
  } else if (ib || sat) {
    noUni++;
  }

  // Extra accepted universities mentioned next to an admission word.
  for (const { l } of lines) {
    if (!/합격|offer|최초합|입학/i.test(l)) continue;
    // Lines about students the teacher taught are not the teacher's own admissions.
    if (STUDENT_WORDS.test(l)) continue;
    for (const u of findUnis(l)) {
      if (usedUnis.has(u.name)) continue;
      usedUnis.add(u.name);
      const d = detailFor(l, new RegExp(u.name.slice(0, 2)));
      rows.push({
        teacher_id: t.id, university: u.name, major: '', result: 'accepted',
        admission_year: '', curriculum: ib ? 'IB' : sat ? 'SAT' : '',
        ib_total: ib?.v ?? '', sat_total: sat ?? '', detail: d.text, source: 'bio-line',
        flags: ['accepted-from-text', 'scores-from-same-teacher', d.flag, ib?.predicted ? 'ib-predicted-only' : ''].filter(Boolean).join(' '),
      });
    }
  }
}

const cols = ['approve', 'teacher_id', 'university', 'major', 'result', 'admission_year', 'curriculum', 'ib_total', 'sat_total', 'detail', 'source', 'flags'];
fs.writeFileSync(OUT, '\ufeff' + [cols.join(','), ...rows.map(r => cols.map(c => csv(c === 'approve' ? '' : r[c])).join(','))].join('\n'));
const withScore = rows.filter(r => r.ib_total || r.sat_total).length;
console.log(JSON.stringify({ teachers: data.length, rows: rows.length, enrolled: rows.filter(r => r.result === 'enrolled').length, accepted: rows.filter(r => r.result === 'accepted').length, withScore, withYear: rows.filter(r => r.admission_year).length, withDetail: rows.filter(r => r.detail).length, scoresButNoUniversity: noUni }));
