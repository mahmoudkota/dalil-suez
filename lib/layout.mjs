/* Static site generator for the Suez city directory.
   node build.mjs   -> writes ./dist */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);

const A = require('../src/arabic.js');
const SEARCH = require('../src/search.js');

const ROOT = path.dirname(path.dirname(new URL(import.meta.url).pathname));
const DIST = path.join(ROOT, 'dist');
/* a hash of the icon bytes: the service worker's cache name and the apple-touch-icon URL
   both carry it, so new art can never be answered from an old cache */
export const ICON_HASH = crypto.createHash('sha1').update(
  fs.readdirSync(path.join(ROOT, 'src/icons')).sort().map((f) => f + ':' + crypto.createHash('sha1')
    .update(fs.readFileSync(path.join(ROOT, 'src/icons', f))).digest('hex')).join('|')
).digest('hex').slice(0, 8);

/* Load .env from the project root so a build never depends on hand-typed env vars.
   Real environment variables win over the file. */
const ENV_FILE = path.join(ROOT, '.env');
if (fs.existsSync(ENV_FILE)) {
  for (const line of fs.readFileSync(ENV_FILE, 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^['"]|['"]$/g, '');
  }
}

const SITE_URL = (process.env.SITE_URL || 'https://suez-directory.surge.sh').replace(/\/$/, '');
const SITE_NAME = 'دليل السويس';
/* prefilled WhatsApp link to the app owner, built by the link tool (wa.me/201032624248) */
const WA_CONTACT = 'https://wa.me/201032624248?text=%D8%A7%D9%84%D8%B3%D9%84%D8%A7%D9%85+%D8%B9%D9%84%D9%8A%D9%83%D9%85%D8%8C+%D8%B9%D9%86%D8%AF%D9%8A+%D9%86%D8%B4%D8%A7%D8%B7+%D9%81%D9%8A+%D8%A7%D9%84%D8%B3%D9%88%D9%8A%D8%B3+%D9%88%D8%B9%D8%A7%D9%8A%D8%B2+%D8%A3%D8%B6%D9%8A%D9%81%D9%87+%D8%B9%D9%84%D9%89+%D8%AF%D9%84%D9%8A%D9%84+%D8%A7%D9%84%D8%B3%D9%88%D9%8A%D8%B3.';
const CITY = 'السويس';
const SB_URL = process.env.SUPABASE_URL || '';
const SB_ANON = process.env.SUPABASE_ANON_KEY || '';
const MODE = SB_URL && SB_ANON ? 'supabase' : 'static';
/* Where the data actually came from: 'supabase', 'bundled', or 'bundled-offline'.
   Deploys check this, not MODE. */
let DATA_SOURCE = 'bundled';

let categories = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/categories.json'), 'utf8'));
let raw = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/businesses.json'), 'utf8'));

/* With a Supabase project configured the database is the build's source of truth.
   A failed fetch or a suspiciously small result set STOPS the build: falling back to the
   bundled JSON would silently ship a stale copy of the directory.
   ALLOW_BUNDLED=1 is the only way to build offline, and it says so loudly. */
if (SB_URL && SB_ANON) {
  const base = SB_URL.replace(/\/$/, '');
  const H = { apikey: SB_ANON, Authorization: 'Bearer ' + SB_ANON };
  const getJson = async (pathAndQuery) => {
    const r = await fetch(base + pathAndQuery, { headers: H });
    const text = await r.text();
    if (!r.ok) throw new Error(pathAndQuery.split('?')[0] + ' -> HTTP ' + r.status + ': ' + text.slice(0, 200));
    return JSON.parse(text);
  };
  let dbCats;
  let dbRows;
  try {
    dbCats = await getJson('/rest/v1/categories?select=id,slug,name_ar,sort_order&order=sort_order');
    dbRows = await getJson('/rest/v1/businesses?select=*&status=eq.published&order=is_featured.desc,name_ar.asc');
  } catch (e) {
    if (process.env.ALLOW_BUNDLED !== '1') {
      throw new Error('Supabase fetch failed (' + e.message + '). Refusing to build from bundled data. '
        + 'Fix the connection, or set ALLOW_BUNDLED=1 for a deliberate offline build.');
    }
    DATA_SOURCE = 'bundled-offline';
    console.warn('!! ALLOW_BUNDLED=1: building from bundled data, NOT the database. ' + e.message);
  }
  if (dbRows) {
    if (!Array.isArray(dbCats) || !dbCats.length) throw new Error('Supabase returned no categories; refusing to build.');
    if (!Array.isArray(dbRows) || !dbRows.length) throw new Error('Supabase returned no published businesses; refusing to build.');
    const MIN = Number(process.env.MIN_BUSINESSES || 0);
    if (dbRows.length < MIN) {
      throw new Error('Supabase returned ' + dbRows.length + ' published rows, below MIN_BUSINESSES=' + MIN
        + '. Refusing to build a smaller directory than expected.');
    }
    const byId = Object.fromEntries(dbCats.map((c) => [c.id, c]));
    raw = dbRows.map((r) => {
      const c = byId[r.category_id] || {};
      return {
        id: r.import_key || r.id, dbId: r.id, parentDbId: r.parent_id || null, slug: r.slug, name: r.name_ar, cat: c.name_ar || '', sub: '',
        address: r.address || '', area: r.area || '', phone: r.phone || '', hours: r.hours || '',
        website: r.website || '', facebook: r.facebook || '', instagram: r.instagram || '',
        tiktok: r.tiktok || '', desc: r.description || '', source: r.source_url || '',
        verified: r.verified_at || '', featured: !!r.is_featured, offer: '', demo: false, wa: r.whatsapp || ''
      };
    });
    const byName = Object.fromEntries(categories.map((c) => [c.name, c]));
    const bySlug = Object.fromEntries(categories.map((c) => [c.slug, c]));
    categories = dbCats.map((c) => {
      const local = byName[c.name_ar] || bySlug[c.slug] || bySlug[({ doctors: 'health', 'social-media': 'social' })[c.slug]] || {};
      return { id: c.id, slug: c.slug, name: c.name_ar, icon: local.icon || 'grid', subs: local.subs || [], aliases: local.aliases || [] };
    });
    categories.sort((a, b) => (a.slug === 'social-media' ? -1 : b.slug === 'social-media' ? 1 : 0));
    DATA_SOURCE = 'supabase';
    console.log('build source: supabase, ' + raw.length + ' published rows, ' + categories.length + ' categories');
  }
}

/* A visitor types whatever they have: a full link, facebook.com/page, m.facebook.com/…,
   fb.com/…, or just the page name. Everything is stored as one clean canonical link,
   and anything that is not a Facebook page is rejected (returns null) so the form can say so. */
const normFb = (raw) => {
  const s = String(raw == null ? '' : raw).trim().replace(/\s+/g, '');
  if (!s) return '';
  let rest;
  const m = s.match(/^(?:https?:\/\/)?(?:[a-z]{2,3}\.)?(?:www\.|m\.|web\.|mobile\.)?(?:facebook\.com|fb\.com|fb\.me|facebook\.me)\/(.+)$/i);
  if (m) rest = m[1];
  else if (/^@?[A-Za-z0-9._-]{3,}$/.test(s) && !/\.[a-z]{2,4}$/i.test(s)) rest = s;
  else return null;
  rest = rest.replace(/^@/, '');
  if (!/^profile\.php\?/i.test(rest)) rest = rest.split('?')[0].split('#')[0];
  rest = rest.replace(/\/+$/, '');
  if (!rest || !/^[A-Za-z0-9._\-/?=&%]+$/.test(rest)) return null;
  return 'https://www.facebook.com/' + rest;
};

/* one WhatsApp link whatever is stored: a wa.me link, 01012345678, +2010…, 2010…
   self-contained on purpose: the same function source is reused in the admin page */
const waHref = (raw) => {
  const s = String(raw == null ? '' : raw).trim();
  if (!s) return '';
  const m = s.match(/wa\.me\/(\d+)/i);
  let d = m ? m[1] : s.replace(/[^\d]/g, '');
  if (!d) return '';
  if (d.indexOf('00') === 0) d = d.slice(2);
  if (!(d.indexOf('20') === 0 && d.length >= 12)) {
    if (d.charAt(0) === '0') d = '20' + d.slice(1);
    else if (d.length === 10 && d.charAt(0) === '1') d = '20' + d;
  }
  if (d.length < 10) return '';
  return 'https://wa.me/' + d;
};

/* ---- slugs, unique ---- */
const used = new Set();
const items = raw.map((it, i) => {
  it.id = it.id || 'b' + String(i + 1).padStart(3, '0');
  let slug = it.slug || A.slug(it.name, it.id.replace(/^b/, ''));
  while (used.has(slug)) slug = slug + '-x';
  used.add(slug);
  it.slug = slug;
  const digits = A.digits(it.phone || '');
  it.mobile = /^(20)?1[0125]/.test(digits);
  it.aliases = it.aliases || [];
  it.wa = waHref(it.wa) || (it.mobile ? 'https://wa.me/' + A.waNumber(it.phone, '20') : '');
  return it;
});

/* the database is the source of truth for names and slugs; the pinned file only adds
   Arabic search aliases for the owner's listing so "كوتا" still finds him */
const pinnedFile = path.join(ROOT, 'data/pinned.json');
const pinned = fs.existsSync(pinnedFile) ? JSON.parse(fs.readFileSync(pinnedFile, 'utf8')) : [];
const pinnedById = Object.fromEntries(pinned.map((p) => [p.id, p]));
items.forEach((it) => {
  const p = pinnedById[it.id];
  if (p && p.aliases) { it.aliases = p.aliases; delete it.__hay; }
});

/* rows flagged out of scope stay in the data but are not shown */
const hiddenFile = path.join(ROOT, 'data/hidden.json');
const hiddenIds = new Set();
if (fs.existsSync(hiddenFile)) {
  JSON.parse(fs.readFileSync(hiddenFile, 'utf8')).rows.forEach((r) => hiddenIds.add(r.id));
}
items.forEach((it) => { if (hiddenIds.has(it.id)) it.hidden = true; });

/* categories hidden from the site only: the rows stay in the database, they just stop being
   published here. data/hide-categories.json lists the slugs. */
let HIDE_CATS = [];
try { HIDE_CATS = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/hide-categories.json'), 'utf8')); } catch (e) { HIDE_CATS = []; }
const hiddenCatNames = new Set(categories.filter((c) => HIDE_CATS.indexOf(c.slug) !== -1).map((c) => c.name));
items.forEach((it) => { if (hiddenCatNames.has(it.cat)) it.hidden = true; });
const isHiddenCat = (slug) => HIDE_CATS.indexOf(slug) !== -1;

/* branch groups come from the database: children point at their parent with parent_id */
const byDbId = Object.fromEntries(items.filter((i) => i.dbId).map((i) => [i.dbId, i]));
const childrenOf = {};
items.forEach((it) => {
  if (it.parentDbId && byDbId[it.parentDbId]) {
    (childrenOf[it.parentDbId] = childrenOf[it.parentDbId] || []).push(it);
  }
});
items.forEach((it) => {
  const kids = childrenOf[it.dbId];
  if (!kids || !kids.length) return;
  const all = [it].concat(kids);
  it.groupName = it.name;
  it.branches = all.map((r) => ({
    id: r.id, name: r.name, area: r.area, address: r.address, phone: r.phone,
    wa: r.wa, hours: r.hours, note: '', sourced: false,
    mapQuery: [r.name, r.area].filter(Boolean).join(' ')
  }));
  it.branchCount = it.branches.length;
  kids.forEach((r) => { r.hidden = true; r.parentSlug = it.slug; });
});

/* display-only category labels, keyed by slug: the name stays the join key for businesses,
   aliases and search, only the wording people read changes */
let CAT_LABELS = {};
try { CAT_LABELS = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/category-labels.json'), 'utf8')); } catch (e) { CAT_LABELS = {}; }
categories.forEach((c) => { c.label = CAT_LABELS[c.slug] || c.name; });
const labelByName = Object.fromEntries(categories.map((c) => [c.name, c.label]));
const catLabel = (n) => (n && labelByName[n]) || n || '';

/* each row carries its category's Arabic aliases so a search for مطاعم or سوشيال finds it */
const aliasByCat = Object.fromEntries(categories.map((c) => [c.name, c.aliases || []]));
items.forEach((it) => { it.catAliases = aliasByCat[it.cat] || []; delete it.__hay; });
const counts = SEARCH.counts(items);
/* a category with nothing in it is hidden everywhere (no nav entry, no page, no sitemap line),
   unless it is listed in data/always-show.json — those keep their card and an empty page. */
const hasOffers = items.some((i) => i.offer && !i.hidden);
let alwaysShow = [];
try { alwaysShow = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/always-show.json'), 'utf8')); } catch (e) { alwaysShow = []; }
const emptyCats = new Set(categories
  .filter((c) => (c.slug === 'offers' ? !hasOffers : !(counts.byCat[c.name] > 0)))
  .filter((c) => alwaysShow.indexOf(c.slug) === -1)
  .map((c) => c.name));
const visibleCategories = categories.filter((c) => !emptyCats.has(c.name) && !isHiddenCat(c.slug));
const areas = Object.keys(counts.byArea).sort();

/* The area list for the submit form and the filter chips. Two grounded sources only:
   the administrative districts and sub-areas of Suez governorate, and every distinct area
   the published rows already use (so a name in the data can never fall out of the list). */
const AREA_FILE = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/areas-full.json'), 'utf8'));
const AREA_EXCLUDE = AREA_FILE.exclude || [];
const DISTRICTS = AREA_FILE.districts.slice();
const SUB_AREAS = AREA_FILE.sub
  .concat(areas.filter((a) => a && DISTRICTS.indexOf(a) < 0 && AREA_FILE.sub.indexOf(a) < 0))
  .filter((a, i, arr) => arr.indexOf(a) === i && AREA_EXCLUDE.indexOf(a) < 0);
const AREAS_ALL = DISTRICTS.concat(SUB_AREAS);
const catBySlug = Object.fromEntries(categories.map((c) => [c.slug, c]));
const catSlugByName = Object.fromEntries(categories.map((c) => [c.name, c.slug]));

/* ---- helpers ---- */
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const abs = (p) => SITE_URL + p;

const ICONS = {
  utensils: '<path d="M4 3v7a2 2 0 0 0 2 2h0V3m0 0v18M9 3c-1 2-1 5 0 7M17 3c-2 3-2 7 0 9v9"/>',
  stethoscope: '<path d="M6 3v6a4 4 0 0 0 8 0V3M10 17a4 4 0 0 0 8 0v-3"/><circle cx="18" cy="10" r="2"/>',
  bag: '<path d="M4 8h16l-1.5 12h-13L4 8zm4 0V6a4 4 0 0 1 8 0v2"/>',
  wrench: '<path d="M14 4a4 4 0 1 0 5 5l-9 9-3 1 1-3 9-9a4 4 0 0 0-3-3z"/>',
  book: '<path d="M4 5a2 2 0 0 1 2-2h13v18H6a2 2 0 0 0-2 2V5z"/><path d="M8 7h7"/>',
  sparkles: '<path d="M12 3l1.8 4.6L18 9.5l-4.2 1.9L12 16l-1.8-4.6L6 9.5l4.2-1.9L12 3zM18 15l.9 2.2 2.1.8-2.1.9L18 21l-.9-2.1-2.1-.9 2.1-.8L18 15z"/>',
  building: '<path d="M4 21V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v16M16 9h3a1 1 0 0 1 1 1v11M8 7h4M8 11h4M8 15h4M2 21h20"/>',
  tag: '<path d="M3 12V4h8l9 9-8 8-9-9z"/><circle cx="7.5" cy="7.5" r="1.5"/>',
  gem: '<path d="M6 3h12l3 6-9 12L3 9l3-6z"/><path d="M3 9h18M9 3l3 18M15 3l-3 18"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M16 16l5 5"/>',
  home: '<path d="M4 11l8-7 8 7v9a1 1 0 0 1-1 1h-5v-6H10v6H5a1 1 0 0 1-1-1v-9z"/>',
  grid: '<path d="M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  phone: '<path d="M5 3h4l2 5-3 2a12 12 0 0 0 6 6l2-3 5 2v4a2 2 0 0 1-2 2A17 17 0 0 1 3 5a2 2 0 0 1 2-2z"/>',
  pin: '<path d="M12 21s7-6.4 7-11a7 7 0 1 0-14 0c0 4.6 7 11 7 11z"/><circle cx="12" cy="10" r="2.5"/>',
  /* original mark: a simple gear ring with a flame inside, inspired by the Suez flag,
     drawn for this site and not the governorate emblem */
  gearflame: '<g fill="#FFFFFF" stroke="none"><rect x="13.8" y="0.9" width="4.4" height="6.4" rx="0.7" transform="rotate(0 12 12)"/><rect x="13.8" y="0.9" width="4.4" height="6.4" rx="0.7" transform="rotate(45 12 12)"/><rect x="13.8" y="0.9" width="4.4" height="6.4" rx="0.7" transform="rotate(90 12 12)"/><rect x="13.8" y="0.9" width="4.4" height="6.4" rx="0.7" transform="rotate(135 12 12)"/><rect x="13.8" y="0.9" width="4.4" height="6.4" rx="0.7" transform="rotate(180 12 12)"/><rect x="13.8" y="0.9" width="4.4" height="6.4" rx="0.7" transform="rotate(225 12 12)"/><rect x="13.8" y="0.9" width="4.4" height="6.4" rx="0.7" transform="rotate(270 12 12)"/><rect x="13.8" y="0.9" width="4.4" height="6.4" rx="0.7" transform="rotate(315 12 12)"/><circle cx="12" cy="12" r="8.3"/></g><g transform="translate(12 12) scale(1.2) translate(-12 -12)" fill="#C8102E" stroke="none"><path d="M12 6.6c2.4 2 3.6 3.8 3.6 5.4a3.6 3.6 0 1 1-7.2 0c0-1.4.8-2.7 2.1-3.9.1.9.5 1.5 1.2 1.9-.4-1.4-.3-2.5.3-3.4z"/></g>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l4 2"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a15 15 0 0 1 0 18a15 15 0 0 1 0-18z"/>',
  wa: '<path d="M4 20l1.4-4A8 8 0 1 1 12 20a8 8 0 0 1-4-1L4 20z"/><path d="M9 9c0 3 3 6 6 6"/>',
};
const icon = (name, cls = 'i') => `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ICONS.grid}</svg>`;

/* ---- shared layout ---- */
/* the install prompt: rendered in the home hero, and in the footer on every other page */
const INSTALL_BLOCK = `
<div class="install" id="install-block" hidden>
  <button class="btn-install" type="button" id="install-go"><svg viewBox='0 0 24 24' width='15' height='15' fill='none' stroke='currentColor' stroke-width='1.9' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><path d='M12 4v9'/><path d='M8.4 9.6 12 13.2l3.6-3.6'/><path d='M5 18.5h14'/></svg> ثبّت التطبيق</button>
  <div class="install-steps" id="install-steps" hidden>
    <p>عشان تضيفه على شاشتك الرئيسية:</p>
    <ol>
      <li>اضغط زر المشاركة <svg viewBox='0 0 24 24' width='15' height='15' fill='none' stroke='currentColor' stroke-width='1.8' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><path d='M12 3.5v10.5'/><path d='M8.6 6.9 12 3.5l3.4 3.4'/><path d='M7.2 11H5.7A1.7 1.7 0 0 0 4 12.7v5.6A1.7 1.7 0 0 0 5.7 20h12.6a1.7 1.7 0 0 0 1.7-1.7v-5.6A1.7 1.7 0 0 0 18.3 11h-1.5'/></svg> في سفاري.</li>
      <li>اختار «إضافة إلى الشاشة الرئيسية».</li>
    </ol>
  </div>
  <div class="install-steps" id="install-steps-android" hidden>
    <p>عشان تضيفه على شاشتك الرئيسية:</p>
    <ol>
      <li>اضغط قائمة <span aria-hidden="true">&#8942;</span> في أعلى المتصفح.</li>
      <li>اختار «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية».</li>
    </ol>
  </div>
  <button class="install-later" type="button" id="install-later">مش دلوقتي</button>
</div>
`;

function layout({ title, desc, canonical, body, page, active = '', jsonld, admin = false, prefix = '', noindex = false }) {
  const P = admin ? '../' : prefix;
  const head = `<!doctype html>
<html lang="ar" dir="rtl" data-theme="${process.env.THEME || 'suez'}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${esc(canonical)}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="${esc(SITE_NAME)}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${esc(canonical)}">
<meta property="og:locale" content="ar_EG">
<meta name="theme-color" content="#0E5C7D">
${noindex ? '<meta name="robots" content="noindex, nofollow">' : ''}
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
<meta name="apple-mobile-web-app-title" content="دليل السويس">
<link rel="manifest" href="${P}manifest.webmanifest">
<link rel="apple-touch-icon" href="${P}icons/apple-touch-icon.png?v=${ICON_HASH}">
<link rel="icon" href="${P}icons/favicon.ico" sizes="any">
<link rel="icon" type="image/svg+xml" href="${P}icons/app-icon.svg">
<link rel="icon" type="image/png" sizes="32x32" href="${P}icons/favicon-32.png">
<link rel="icon" type="image/png" sizes="16x16" href="${P}icons/favicon-16.png">
<link rel="preload" href="${P}assets/fonts/cairo-arabic.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="${P}assets/styles.css">
${jsonld ? `<script type="application/ld+json">${JSON.stringify(jsonld)}</script>` : ''}
</head>
<body data-page="${page}" data-prefix="${P}">`;

  const header = `
<header class="top">
  <div class="wrap">
    <a class="brand" href="${P}index.html"><span class="dot">${icon('gearflame', 'i')}</span>${esc(SITE_NAME)}</a>
    <form id="top-search" role="search">
      <label class="sr" for="top-q" hidden>بحث</label>
      <input id="top-q" type="search" placeholder="دوّر على نشاط أو خدمة" autocomplete="off">
      <button class="icon-btn" type="submit" aria-label="بحث">${icon('search')}</button>
    </form>
  </div>
</header>`;

  const nav = `
<nav class="bottom-nav" aria-label="التنقل">
  <a href="${P}index.html" class="${active === 'home' ? 'active' : ''}">${icon('home')}<span>الرئيسية</span></a>
  <a href="${P}search.html" class="${active === 'search' ? 'active' : ''}">${icon('search')}<span>بحث</span></a>
  <a href="${P}index.html#cats" class="${active === 'cats' ? 'active' : ''}">${icon('grid')}<span>الأقسام</span></a>
  <a href="${P}submit.html" class="${active === 'submit' ? 'active' : ''}">${icon('plus')}<span>أضف نشاطك</span></a>
</nav>`;


  const footer = `
<footer class="site">
  <div class="wrap">
    <div class="contact-block">
      <p class="contact-line">للتواصل مع مسؤول التطبيق أ. محمود</p>
      <a class="btn btn-wa" href="${WA_CONTACT}" target="_blank" rel="noopener">${icon('wa')} واتساب</a>
    </div>
    <p>${esc(SITE_NAME)} — دليل الأنشطة والخدمات في ${esc(CITY)}.</p>
    <p><a href="${P}submit.html">أضف نشاطك</a> · <a href="${P}admin.html">لوحة التحكم</a></p>
    ${active === 'home' ? '' : INSTALL_BLOCK}

  </div>
</footer>`;

  return head + header + (admin ? '' : '') + body + footer + nav + `
<script src="${P}data/config.js"></script>
<script src="${P}assets/arabic.js"></script>
<script src="${P}assets/search.js"></script>
<script src="${P}assets/csv.js"></script>
<script src="${P}assets/store.js"></script>
<script src="${P}${admin ? 'assets/admin.js' : 'assets/app.js'}"></script>
<script src="${P}assets/pwa.js" defer></script>
</body>
</html>`;
}

export { layout, esc, normFb, waHref, DISTRICTS, SUB_AREAS, AREAS_ALL, INSTALL_BLOCK, catLabel, CAT_LABELS, isHiddenCat, HIDE_CATS, icon, items, categories, visibleCategories, emptyCats, counts, areas, catBySlug, SITE_URL, SITE_NAME, CITY, MODE, SB_URL, SB_ANON, DATA_SOURCE, DIST, ROOT };
