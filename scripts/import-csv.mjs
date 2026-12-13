/* Import the collected CSV into data/businesses.json and print what it did. */
import fs from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const CSV = require('../src/csv.js');
const A = require('../src/arabic.js');

const src = process.argv[2];
const out = process.argv[3] || new URL('../data/businesses.json', import.meta.url).pathname;
const text = fs.readFileSync(src, 'utf8');
const rows = CSV.parse(text);
const parsed = CSV.rowsToItems(rows);

const clean = (s) => String(s == null ? '' : s).replace(/\s+/g, ' ').replace(/^[ ,;]+|[ ,;]+$/g, '').trim();

const seen = new Map();
const kept = [];
const dropped = [];
let fixed = 0;

for (const raw of parsed.items) {
  const it = {};
  for (const k of Object.keys(raw)) it[k] = clean(raw[k]);
  if (!it.name) { dropped.push({ reason: 'no name', row: it }); continue; }

  /* phones: keep what the business publishes, just tidy spacing */
  if (it.phone) {
    const before = it.phone;
    it.phone = it.phone.replace(/[^\d+]/g, ' ').replace(/\s+/g, ' ').trim();
    if (it.phone !== before) fixed++;
  }
  /* urls: add https:// when the source dropped the scheme */
  for (const k of ['website', 'facebook', 'instagram', 'tiktok', 'source']) {
    if (it[k] && /^(www\.|[a-z0-9-]+\.[a-z]{2,}\/)/i.test(it[k])) { it[k] = 'https://' + it[k]; fixed++; }
  }
  if (it.verified) {
    const m = it.verified.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
    if (m) it.verified = `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
  }

  const key = A.normalize(it.name) + '|' + A.normalize(it.area);
  if (seen.has(key)) { dropped.push({ reason: 'duplicate of ' + seen.get(key), row: it }); continue; }
  seen.set(key, it.name + ' / ' + it.area);
  it.demo = false;
  it.featured = false;
  it.offer = '';
  kept.push(it);
}

/* pinned rows survive every re-import: they are re-applied after the CSV is merged */
const pinnedPath = new URL('../data/pinned.json', import.meta.url).pathname;
if (fs.existsSync(pinnedPath)) {
  const pinned = JSON.parse(fs.readFileSync(pinnedPath, 'utf8'));
  const keys = new Set(kept.map((it) => A.normalize(it.name) + '|' + A.normalize(it.area)));
  for (const p of pinned) {
    const k = A.normalize(p.name) + '|' + A.normalize(p.area);
    if (!keys.has(k)) { kept.unshift(p); keys.add(k); }
  }
}

/* ids in file order */
let n = 0;
kept.forEach((it) => { if (!it.id) it.id = 'b' + String(++n).padStart(3, '0'); });

fs.writeFileSync(out, JSON.stringify(kept, null, 1));

const byCat = {};
kept.forEach((it) => { byCat[it.cat || '(بدون)'] = (byCat[it.cat || '(بدون)'] || 0) + 1; });
const fill = {};
for (const k of ['address', 'area', 'phone', 'hours', 'website', 'facebook', 'instagram', 'tiktok', 'desc', 'source', 'verified']) {
  fill[k] = kept.filter((it) => it[k]).length;
}
const phones = kept.map((it) => A.digits(it.phone)).filter(Boolean);
const landline = phones.filter((p) => p.startsWith('062') || p.startsWith('622')).length;
const mobile = phones.filter((p) => /^(01|201)/.test(p)).length;
const other = phones.length - landline - mobile;
const dupNames = {};
kept.forEach((it) => { const n = A.normalize(it.name); dupNames[n] = (dupNames[n] || 0) + 1; });
const repeated = Object.entries(dupNames).filter(([, n]) => n > 1);

console.log('rows in file      :', parsed.items.length);
console.log('kept              :', kept.length);
console.log('dropped           :', dropped.length);
dropped.slice(0, 10).forEach((d) => console.log('   -', d.reason, '|', d.row.name, '|', d.row.area));
console.log('field fixes       :', fixed);
console.log('missing columns   :', parsed.missing.join(', ') || 'none');
console.log('by category       :', JSON.stringify(byCat, null, 0));
console.log('field fill        :', JSON.stringify(fill));
console.log('phones            :', JSON.stringify({ total: phones.length, landline, mobile, other }));
console.log('same name, >1 area:', repeated.length ? repeated.map(([n, c]) => n + ' x' + c).join(', ') : 'none');
