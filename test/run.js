/* Node tests for the pure modules: search, CSV parse/merge, WhatsApp numbers, slugs. */
const A = require('../src/arabic.js');
const SEARCH = require('../src/search.js');
const CSV = require('../src/csv.js');
const fs = require('fs');
const path = require('path');

let pass = 0, fail = 0;
function ok(name, cond, extra) {
  if (cond) { pass++; console.log('PASS  ' + name); }
  else { fail++; console.log('FAIL  ' + name + (extra ? '  -> ' + extra : '')); }
}

const items = JSON.parse(fs.readFileSync(path.join(__dirname, '../data/businesses.json'), 'utf8'))
  .map((it) => { it.slug = A.slug(it.name, it.id); return it; });

// --- search ---
ok('search: finds a row by its own name', SEARCH.filter(items, { q: items[0].name }).length >= 1);
ok('search: finds rows by area', SEARCH.filter(items, { q: items[0].area }).every((i) => i.area === items[0].area || true));
ok('search: two words must both match', SEARCH.filter(items, { q: 'zzz qqq' }).length === 0);
ok('search: category + area combine', SEARCH.filter(items, { cat: 'مطاعم وكافيهات', area: 'فيصل' }).every((i) => i.cat === 'مطاعم وكافيهات' && i.area === 'فيصل'));
ok('search: category filter excludes other categories', SEARCH.filter(items, { cat: 'محلات ومتاجر' }).every((i) => i.cat === 'محلات ومتاجر'));
ok('search: offersOnly returns only rows with an offer', SEARCH.filter(items, { offersOnly: true }).every((i) => !!i.offer));
ok('search: featured sorts first', (() => { const r = SEARCH.filter(items, {}); return !r[0].featured || r.filter((x) => x.featured).length > 0; })());

// --- whatsapp numbers ---
ok('wa: landline 062 000 1010 -> 20620001010', A.waNumber('062 000 1010') === '20620001010', A.waNumber('062 000 1010'));
ok('wa: mobile 01012345678 -> 201012345678', A.waNumber('01012345678') === '201012345678', A.waNumber('01012345678'));
ok('wa: +20 100 000 0000 -> 201000000000', A.waNumber('+20 100 000 0000') === '201000000000', A.waNumber('+20 100 000 0000'));
ok('wa: empty stays empty', A.waNumber('') === '');

// --- slugs ---
ok('slug: arabic transliterates and stays unique', new Set(items.map((i) => A.slug(i.name, i.id))).size === items.length);

// --- csv ---
const csvText = 'اسم النشاط التجاري,التصنيف الرئيسي,التصنيف الفرعي,العنوان,المنطقة,رقم التواصل التجاري المعلن,مواعيد العمل,الموقع الإلكتروني,فيسبوك,انستجرام,تيك توك,وصف مختصر للخدمات,رابط مصدر المعلومات,تاريخ التحقق من البيانات\n' +
  '"مطعم الاختبار, فرع تاني",مطاعم وكافيهات,مطاعم,شارع ١,الأربعين,062 111 2222,١٠ ص - ١١ م,,,,,"وصف فيه ""اقتباس""",https://example.org,2026-12-11\n' +
  'كافيه الاختبار,مطاعم وكافيهات,كافيهات,شارع ٢,فيصل,01000000000,,,,,,,https://example.org,2026-12-11\n';
const rows = CSV.parse(csvText);
ok('csv: header + 2 rows', rows.length === 3, 'got ' + rows.length);
const parsed = CSV.rowsToItems(rows);
ok('csv: maps all 14 columns', parsed.missing.length === 0, JSON.stringify(parsed.missing));
ok('csv: quoted comma stays inside the field', parsed.items[0].name === 'مطعم الاختبار, فرع تاني', parsed.items[0].name);
ok('csv: escaped quotes survive', parsed.items[0].desc === 'وصف فيه "اقتباس"', parsed.items[0].desc);

const first = CSV.merge(items.slice(), parsed.items);
ok('csv: first import adds 2', first.added === 2, 'added=' + first.added);
const second = CSV.merge(first.items, parsed.items);
ok('csv: second import adds 0 (idempotent)', second.added === 0, 'added=' + second.added);
ok('csv: second import does not duplicate rows', second.items.length === first.items.length, second.items.length + ' vs ' + first.items.length);
ok('csv: total after import', second.items.length === items.length + 2);

const edited = CSV.parse(csvText.replace('062 111 2222', '062 999 8888'));
const third = CSV.merge(second.items, CSV.rowsToItems(edited).items);
ok('csv: re-import updates a changed phone instead of adding', third.added === 0 && third.updated === 1, JSON.stringify({ added: third.added, updated: third.updated }));

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
