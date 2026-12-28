// Downloads each university's logo (as used in its English Wikipedia infobox) into
// public/logos/universities/ and records the source file in
// data/university-logos.json. Logos belong to their universities.
//
//   NODE_USE_ENV_PROXY=1 node scripts/fetch-university-logos.mjs          missing ones
//   NODE_USE_ENV_PROXY=1 node scripts/fetch-university-logos.mjs 이름 ...  redo these
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { UNIVERSITIES } from '../lib/universities.js';

const API = 'https://en.wikipedia.org/w/api.php';
const HEADERS = { 'User-Agent': 'university-logo-fetch/1.0' };
const DIR = new URL('../public/logos/universities/', import.meta.url);
const MANIFEST = new URL('../data/university-logos.json', import.meta.url);

// Infobox fields, best first: seals and crests suit a small square better than
// wide wordmarks.
const FIELDS = ['image_name', 'image', 'seal', 'coat_of_arms', 'crest', 'emblem', 'logo'];

// Set a file by hand where the infobox choice is wrong.
const OVERRIDES = {};

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

async function get(url) {
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(url, { headers: HEADERS });
    if (res.ok) return res;
    if (res.status !== 429 || attempt === 4) throw new Error(`HTTP ${res.status} ${url}`);
    await sleep(5000 * (attempt + 1));
  }
}

async function api(params) {
  const query = new URLSearchParams({ format: 'json', formatversion: '2', redirects: '1', ...params });
  return (await get(`${API}?${query}`)).json();
}

async function infoboxFiles(title) {
  const data = await api({ action: 'parse', page: title, prop: 'wikitext', section: '0' });
  const text = data.parse?.wikitext || '';
  return FIELDS.flatMap(field => {
    const match = text.match(new RegExp(`\\|\\s*${field}\\s*=\\s*(?:\\[\\[)?(?:(?:File|Image):)?([^|\\]\\[{}<\\n]+?\\.(?:svg|png|jpe?g|gif))`, 'i'));
    return match ? [`File:${match[1].trim()}`] : [];
  });
}

async function imageInfo(file) {
  const data = await api({ action: 'query', titles: file, prop: 'imageinfo', iiprop: 'url|size', iiurlwidth: '120' });
  return data.query?.pages?.[0]?.imageinfo?.[0];
}

function slug(title) {
  return title.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

async function fetchLogo(name, title) {
  const files = OVERRIDES[name] ? [OVERRIDES[name]] : await infoboxFiles(title);
  const found = [];
  for (const file of files) {
    const info = await imageInfo(file);
    if (info) found.push(info);
  }
  // Prefer a roughly square image; otherwise take the first that exists.
  const info = found.find(i => i.width / i.height > 0.6 && i.width / i.height < 1.7) || found[0];
  if (!info) return null;
  const url = info.thumburl || info.url;
  const extension = url.split('?')[0].match(/\.(png|jpe?g|gif|svg)$/i)?.[1].toLowerCase() || 'png';
  const file = `${slug(title)}.${extension}`;
  writeFileSync(new URL(file, DIR), Buffer.from(await (await get(url)).arrayBuffer()));
  return { file, source: info.descriptionurl };
}

mkdirSync(DIR, { recursive: true });
const manifest = JSON.parse(readFileSync(MANIFEST, 'utf8'));
const asked = process.argv.slice(2);
const names = asked.length ? asked : Object.keys(UNIVERSITIES).filter(name => !manifest[name]);
const missing = [];
for (const name of names) {
  try {
    const logo = await fetchLogo(name, UNIVERSITIES[name][1]);
    if (logo) manifest[name] = logo;
    else missing.push(name);
  } catch (error) {
    missing.push(`${name} (${error.message})`);
  }
  // Save as we go, so an interrupted run keeps what it has.
  writeFileSync(MANIFEST, `${JSON.stringify(manifest, null, 2)}\n`);
  await sleep(300);
}
console.log(`${names.length - missing.length} of ${names.length} fetched`);
if (missing.length) console.log(`No logo:\n${missing.join('\n')}`);
