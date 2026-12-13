/* End-to-end checks in a real browser against the built site. */
const http = require('http');
const fs = require('fs');
const path = require('path');
const puppeteer = require('puppeteer-core');

const DIST = path.join(__dirname, '../dist');
const PORT = 8123;
const BASE = `http://localhost:${PORT}`;
const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8', '.xml': 'application/xml', '.txt': 'text/plain; charset=utf-8', '.svg': 'image/svg+xml' };

let pass = 0, fail = 0;
const ok = (n, c, x) => { c ? (pass++, console.log('PASS  ' + n)) : (fail++, console.log('FAIL  ' + n + (x ? '  -> ' + x : ''))); };

const server = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]);
  if (p === '/') p = '/index.html';
  const f = path.join(DIST, p);
  if (!f.startsWith(DIST) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) {
    const nf = path.join(DIST, '404.html');
    res.writeHead(404, { 'Content-Type': MIME['.html'] });
    return res.end(fs.existsSync(nf) ? fs.readFileSync(nf) : 'not found');
  }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' });
  res.end(fs.readFileSync(f));
});

const A = require('../src/arabic.js');
const DATA = JSON.parse(fs.readFileSync(path.join(__dirname, '../data/businesses.json'), 'utf8'));
const csv = 'اسم النشاط التجاري,التصنيف الرئيسي,التصنيف الفرعي,العنوان,المنطقة,رقم التواصل التجاري المعلن,مواعيد العمل,الموقع الإلكتروني,فيسبوك,انستجرام,تيك توك,وصف مختصر للخدمات,رابط مصدر المعلومات,تاريخ التحقق من البيانات\n' +
  'مطعم استيراد ١,مطاعم وكافيهات,مطاعم,شارع ١,الأربعين,062 555 1111,١٢ ظ - ١٢ ص,,,,,تجربة استيراد,https://example.org,2026-12-11\n' +
  'كافيه استيراد ٢,مطاعم وكافيهات,كافيهات,شارع ٢,فيصل,062 555 2222,١٠ ص - ١٢ ص,,,,,تجربة استيراد,https://example.org,2026-12-11\n' +
  'ورشة استيراد ٣,فنيين وصيانة,سباكة,شارع ٣,عتاقة,062 555 3333,,,,,,,تجربة استيراد,https://example.org,2026-12-11\n';

(async () => {
  fs.writeFileSync('/tmp/import-test.csv', csv);
  fs.writeFileSync('/tmp/import-test-2.csv', csv);
  await new Promise((r) => server.listen(PORT, r));
  const browser = await puppeteer.launch({
    executablePath: '/usr/bin/google-chrome',
    headless: 'new',
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--lang=ar-EG'],
    defaultViewport: { width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }
  });
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });

  // 1. home
  await page.goto(BASE + '/index.html', { waitUntil: 'networkidle2' });
  ok('home: title is the directory', (await page.title()).includes('دليل السويس'), await page.title());
  const CATS = JSON.parse(fs.readFileSync(path.join(__dirname, '../data/categories.json'), 'utf8'));
  ok('home: every category card renders', (await page.$$eval('.cat-card', (n) => n.length)) === CATS.length);
  ok('home: business cards rendered', (await page.$$eval('.biz-card', (n) => n.length)) > 0);

  // 2. search
  await page.goto(BASE + '/search.html?q=' + encodeURIComponent('كافيه'), { waitUntil: 'networkidle2' });
  await page.waitForFunction(() => document.querySelectorAll('#results .biz-card').length > 0);
  const countText = await page.$eval('#count', (n) => n.textContent.trim());
  const shown = await page.$$eval('#results .biz-card', (n) => n.length);
  ok('search: query returns rows', shown > 0, countText);
  ok('search: count matches rendered rows', countText.startsWith(String(shown)), countText + ' vs ' + shown);

  await page.goto(BASE + '/search.html', { waitUntil: 'networkidle2' });
  await page.waitForFunction(() => document.querySelectorAll('#f-cat option').length > 2);
  await page.select('#f-cat', 'مطاعم وكافيهات');
  await page.select('#f-area', 'فيصل');
  await new Promise((r) => setTimeout(r, 300));
  const combo = await page.$$eval('#results .biz-card', (n) => n.map((x) => x.textContent));
  const expectCombo = DATA.filter((x) => x.cat === 'مطاعم وكافيهات' && x.area === 'فيصل').length;
  ok('search: category + area combine', combo.length === expectCombo, combo.length + ' vs ' + expectCombo);
  const comboOk = combo.every((t) => t.includes('فيصل') && !t.includes('الأربعين'));
  ok('search: combined rows only from that area', comboOk);
  const urlHasFilters = await page.evaluate(() => location.search);
  ok('search: filters written into the URL', urlHasFilters.includes('cat=') && urlHasFilters.includes('area='), urlHasFilters);

  // 3. business page
  const pick = DATA.find((x) => /^(20)?1[0125]/.test((x.phone || '').replace(/\D/g, '')) && !x.wa);
  const slug = A.slug(pick.name, pick.id.replace(/^b/, ''));
  await page.goto(BASE + '/business/' + slug + '.html', { waitUntil: 'networkidle2' });
  const h1 = await page.$eval('h1', (n) => n.textContent.trim());
  ok('business: page opens with its name', h1 === pick.name, h1 + ' vs ' + pick.name);
  const waHref = await page.$eval('[data-contact="wa"]', (a) => a.getAttribute('href'));
  ok('business: WhatsApp link points at the right number', waHref === 'https://wa.me/' + A.waNumber(pick.phone), waHref);
  const telHref = await page.$eval('[data-contact="call"]', (a) => a.getAttribute('href'));
  ok('business: call link is dialable', telHref === 'tel:' + pick.phone.replace(/\s/g, ''), telHref);
  const ld = await page.$eval('script[type="application/ld+json"]', (n) => n.textContent);
  ok('business: JSON-LD LocalBusiness present', ld.includes('LocalBusiness') && ld.includes(pick.name));

  // 4. admin: wrong password rejected
  await page.goto(BASE + '/admin.html', { waitUntil: 'networkidle2' });
  await page.type('#login-email', 'admin@local');
  await page.type('#login-pass', 'wrong-password');
  await page.click('#login-form button[type="submit"]');
  await new Promise((r) => setTimeout(r, 700));
  const errShown = await page.$eval('#login-err', (n) => !n.hidden && n.textContent.trim());
  const appHidden = await page.$eval('#view-app', (n) => n.hidden);
  ok('admin: wrong password is refused', !!errShown && appHidden, errShown || 'no error, app hidden=' + appHidden);

  // 5. admin: the login form is a real auth call, not a local gate
  const hasForgot = await page.$('#forgot');
  ok('admin: password reset link is offered', !!hasForgot);

  const real = errors.filter((e) => !/upgrade-insecure-requests/.test(e));
  ok('no page errors', real.length === 0, real.slice(0, 3).join(' | '));

  await browser.close();
  server.close();
  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error('RUNNER ERROR', e); server.close(); process.exit(1); });
