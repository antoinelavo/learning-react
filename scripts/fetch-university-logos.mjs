// Downloads each university's logo (as used in its English Wikipedia infobox) into
// public/logos/universities/ as small PNGs and records the source file in
// data/university-logos.json. Logos belong to their universities. Resizing uses
// the sharp that ships with Next.
//
//   NODE_USE_ENV_PROXY=1 node scripts/fetch-university-logos.mjs          missing ones
//   NODE_USE_ENV_PROXY=1 node scripts/fetch-university-logos.mjs 이름 ...  redo these
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import sharp from 'sharp';
import { UNIVERSITIES } from '../lib/universities.js';

const API = 'https://en.wikipedia.org/w/api.php';
// Wikimedia's robot policy asks for a contact address in the User-Agent.
const HEADERS = { 'User-Agent': 'university-logo-fetch/1.0 (https://www.ibmaster.net)' };
const DIR = new URL('../public/logos/universities/', import.meta.url);
const MANIFEST = new URL('../data/university-logos.json', import.meta.url);

// Infobox fields, best first: seals and crests suit a small square better than
// wide wordmarks.
const FIELDS = ['image_name', 'image', 'seal', 'coat_of_arms', 'crest', 'emblem', 'logo'];

// Set a file by hand where the infobox choice is wrong. null means the article
// only has photos, so the card shows the first letter.
const OVERRIDES = {
  가천대학교: 'File:Gachonemblem.jpg',
  MPSU: null,
};

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

// Wikimedia limits how fast it can be asked; wait as long as it says.
async function get(url) {
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(url, { headers: HEADERS });
    if (res.ok) return res;
    if (res.status !== 429 || attempt === 20) throw new Error(`HTTP ${res.status} ${url}`);
    // Each repeat waits longer than the server asks, so a busy limit can clear.
    const wait = Math.min(300, (Number(res.headers.get('retry-after')) || 5) * (attempt + 1));
    console.log(`rate limited, waiting ${wait}s: ${new URL(url).host}`);
    await sleep(wait * 1000);
  }
}

// Runs a query for many titles (50 per request) and returns each asked title's page.
async function pages(titles, params) {
  const result = new Map();
  for (let i = 0; i < titles.length; i += 50) {
    const batch = titles.slice(i, i + 50);
    const merged = new Map();
    const renames = new Map();
    let next = {};
    do {
      const query = new URLSearchParams({
        action: 'query', format: 'json', formatversion: '2', redirects: '1', titles: batch.join('|'), ...params, ...next,
      });
      const data = await (await get(`${API}?${query}`)).json();
      for (const { from, to } of [...(data.query.normalized || []), ...(data.query.redirects || [])]) renames.set(from, to);
      for (const page of data.query.pages) merged.set(page.title, { ...merged.get(page.title), ...page });
      next = data.continue;
      await sleep(5000);
    } while (next);
    for (const asked of batch) {
      let title = asked;
      for (let hop = 0; renames.has(title) && hop < 4; hop++) title = renames.get(title);
      result.set(asked, merged.get(title));
    }
  }
  return result;
}

function infoboxFiles(text) {
  return FIELDS.flatMap(field => {
    const match = text.match(new RegExp(`\\|\\s*${field}\\s*=\\s*(?:\\[\\[)?(?:(?:File|Image):)?([^|\\]\\[{}<\\n=]+?\\.(?:svg|png|jpe?g|gif))`, 'i'));
    return match ? [`File:${match[1].trim()}`] : [];
  });
}

function slug(title) {
  return title.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

mkdirSync(DIR, { recursive: true });
const manifest = JSON.parse(readFileSync(MANIFEST, 'utf8'));
const asked = process.argv.slice(2);
const names = asked.length ? asked : Object.keys(UNIVERSITIES).filter(name => !manifest[name]);

const titles = [...new Set(names.filter(n => !(n in OVERRIDES)).map(n => UNIVERSITIES[n][1]))];
const articles = await pages(titles, { prop: 'revisions', rvprop: 'content', rvslots: 'main', rvsection: '0' });
const candidates = new Map(
  names.map(name => {
    const text = articles.get(UNIVERSITIES[name][1])?.revisions?.[0]?.slots?.main?.content || '';
    return [name, name in OVERRIDES ? [OVERRIDES[name]].filter(Boolean) : infoboxFiles(text)];
  })
);
const images = await pages([...new Set([...candidates.values()].flat())], { prop: 'imageinfo', iiprop: 'url|size', iiurlwidth: '250' });

const missing = [];
for (const name of names) {
  const found = candidates.get(name).map(file => images.get(file)?.imageinfo?.[0]).filter(Boolean);
  // Campus photos are JPEGs, so use one only when there is nothing else. Then
  // prefer a roughly square image.
  const drawn = found.filter(i => !/\.jpe?g$/i.test(i.url.split('?')[0]));
  const choices = drawn.length ? drawn : found;
  const info = choices.find(i => i.width / i.height > 0.6 && i.width / i.height < 1.7) || choices[0];
  if (!info) {
    missing.push(name);
    continue;
  }
  try {
    const file = `${slug(UNIVERSITIES[name][1])}.png`;
    // Wikimedia refuses scripts that pull original files, so take the thumbnail.
    const image = Buffer.from(await (await get(info.thumburl || info.url)).arrayBuffer());
    await sharp(image)
      .resize(120, 120, { fit: 'inside', withoutEnlargement: true })
      .png({ palette: true })
      .toFile(new URL(file, DIR).pathname);
    manifest[name] = { file, source: info.descriptionurl };
    // Save as we go, so an interrupted run keeps what it has.
    writeFileSync(MANIFEST, `${JSON.stringify(manifest, null, 2)}\n`);
    console.log(`saved ${name}`);
  } catch (error) {
    missing.push(`${name} (${error.message})`);
    console.log(`failed ${name}: ${error.message}`);
  }
  await sleep(1500);
}
console.log(`${names.length - missing.length} of ${names.length} fetched`);
if (missing.length) console.log(`No logo:\n${missing.join('\n')}`);
