import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import {
  layout, esc, icon, items, categories, visibleCategories, emptyCats, counts, areas, catBySlug,
  normFb, waHref, DISTRICTS, SUB_AREAS, AREAS_ALL,
  SITE_URL, SITE_NAME, CITY, MODE, SB_URL, SB_ANON, DATA_SOURCE, DIST, ROOT, ICON_HASH, INSTALL_BLOCK, catLabel, CAT_LABELS, isHiddenCat, HIDE_CATS
} from './lib/layout.mjs';

const write = (rel, content) => {
  const p = path.join(DIST, rel);
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, content);
};
fs.rmSync(DIST, { recursive: true, force: true });
fs.mkdirSync(DIST, { recursive: true });

/* ---------------- category photos (home grid) ---------------- */
const CAT_IMG_DIR = path.join(ROOT, 'src/cats');
const CAT_PHOTOS = {};
if (fs.existsSync(CAT_IMG_DIR)) {
  fs.mkdirSync(path.join(DIST, 'assets/cats'), { recursive: true });
  for (const f of fs.readdirSync(CAT_IMG_DIR)) {
    if (!/\.jpe?g$/i.test(f)) continue;
    fs.copyFileSync(path.join(CAT_IMG_DIR, f), path.join(DIST, 'assets/cats', f));
    const m = f.match(/^(.+?)(-400)?\.jpe?g$/i);
    if (m && !m[2]) CAT_PHOTOS[m[1]] = true;
  }
}


const waLink = (it) => waHref(it.wa || it.phone);
const hasDemo = items.some((i) => i.demo);
const demoBanner = hasDemo ? `
<div class="demo-banner"><div class="wrap"><span>${icon('tag', 'i')}</span>
<div>نسخة تجريبية: الأنشطة والأرقام المعروضة هنا عينات للتصميم فقط. البيانات الحقيقية بتتحمّل من ملف CSV اللي بيتجمع الآن.</div></div></div>` : '';

/* ---------------- cards ---------------- */
const card = (it, prefix = '') => `
<a class="biz-card" href="${prefix}business/${it.slug}.html">
  <div class="biz-main">
    <h3 class="biz-name">${esc(it.name)}</h3>
    <p class="biz-meta">${esc(catLabel(it.sub || it.cat || ''))}${it.area ? ' · ' + esc(it.area) : ''}</p>
    ${it.desc ? `<p class="biz-desc">${esc(it.desc)}</p>` : ''}
    ${it.offer ? `<p class="biz-offer">${esc(it.offer)}</p>` : ''}
    ${it.branchCount ? `<p class="biz-meta">${it.branchCount} فروع · ${esc(it.branches.map((b) => b.area).filter(Boolean).join(' · '))}</p>` : ''}
  </div>
  <div class="biz-side">
    ${it.offer ? '<span class="tag tag-offer">عرض</span>' : ''}
    ${it.branchCount ? `<span class="tag tag-branch">${it.branchCount} فروع</span>` : ''}
    ${it.demo ? '<span class="tag tag-demo">عينة</span>' : ''}
    <span class="biz-phone${it.phone ? '' : ' muted'}">${it.phone ? esc(it.phone) : 'بدون رقم'}</span>
  </div>
</a>`;

/* ---------------- home ---------------- */
const featured = items.filter((i) => i.featured && !i.hidden).slice(0, 6);
const offers = items.filter((i) => i.offer && !i.hidden).slice(0, 6);
const featuredSlugs = new Set(featured.map((i) => i.slug));
const browse = items.filter((i) => !i.hidden && !featuredSlugs.has(i.slug)).slice(0, 8);

/* the hero sentence names only categories that actually have listings,
   so it cannot drift from the data when a category empties out */
const SHORT_CAT = { restaurants: 'مطاعم', doctors: 'عيادات', shops: 'محلات', services: 'فنيين', training: 'تدريب', companies: 'شركات', gold: 'ذهب', venues: 'قاعات' };
const heroCats = categories
  .filter((c) => SHORT_CAT[c.slug] && (counts.byCat[c.name] || 0) > 0)
  .map((c) => SHORT_CAT[c.slug]);
const heroList = heroCats.length > 1
  ? heroCats.slice(0, -1).join('، ') + ' و' + heroCats[heroCats.length - 1]
  : (heroCats[0] || 'أنشطة وخدمات');

// the governorate flag, drawn as a chip under the hero headline (own drawing, not the JPEG)
const FLAG = fs.readFileSync(path.join(ROOT, 'src/icons/flag.svg'), 'utf8')
  .replace(/\s+/g, ' ');  /* the traced flag, exactly as measured from the reference */

const homeBody = `
${demoBanner}
<section class="hero">
  <div class="wrap">
    <h1>كل ${esc(CITY)} في مكان واحد</h1>
    <p>كل الخدمات موجودة داخل دليل السويس</p>
    <form class="hero-search" id="home-search" role="search">
      <label for="home-q" hidden>ابحث</label>
      <input id="home-q" type="search" placeholder="اكتب اسم نشاط أو خدمة…" autocomplete="off">
      <button type="submit">دوّر</button>
    </form>
    ${INSTALL_BLOCK}
    <div class="hero-stats">
      <div><strong>${items.filter((i) => !i.hidden).length}</strong> نشاط</div>
      <div><strong>${categories.length}</strong> قسم</div>
      <div><strong>${areas.length}</strong> منطقة</div>
    </div>
  </div>
</section>

<section class="section" id="cats">
  <div class="wrap">
    <div class="section-head"><h2>الأقسام</h2><a href="search.html">كل الأنشطة</a></div>
    <div class="cats">
      ${visibleCategories.map((c, ci) => {
        const photo = CAT_PHOTOS[c.slug];
        const n = items.filter((i) => i.cat === c.name).length;
        const href = c.slug === 'offers' ? 'offers.html' : (n === 0 ? `category/${c.slug}.html` : (n === 1 ? `business/${items.filter((i) => i.cat === c.name)[0].slug}.html` : `search.html?cat=${encodeURIComponent(c.name)}`));
        const count = c.slug === 'offers' ? offers.length + ' عرض' : (counts.byCat[c.name] || 0) + ' نشاط';
        return `
        <a class="cat-card${photo ? '' : ' no-img'}" href="${href}">
          <span class="ic">${icon(c.icon)}</span>${photo ? `
          <img class="ph" src="assets/cats/${c.slug}-400.jpg" srcset="assets/cats/${c.slug}-400.jpg 400w, assets/cats/${c.slug}.jpg 800w" sizes="(max-width: 480px) 46vw, 220px" width="800" height="600" alt="" loading="${ci < 4 ? 'eager' : 'lazy'}" decoding="async" onerror="if(!this.dataset.r){this.dataset.r=1;this.removeAttribute('srcset');this.src='assets/cats/${c.slug}.jpg'}else{this.closest('.cat-card').classList.add('no-img')}">` : ''}
          <span class="ov"><span class="t">${esc(c.label)}</span><span class="n">${count}</span></span>
        </a>`;
      }).join('')}
    </div>
  </div>
</section>

${featured.length ? `
<section class="section">
  <div class="wrap">
    <div class="section-head"><h2>أنشطة مميزة</h2></div>
    <div class="list">${featured.map((i) => card(i)).join('')}</div>
  </div>
</section>` : ''}

<section class="section">
  <div class="wrap">
    <div class="section-head"><h2>أنشطة في الدليل</h2><a href="search.html">كل الأنشطة (${items.filter((i) => !i.hidden).length})</a></div>
    <div class="list">${browse.map((i) => card(i)).join('')}</div>
  </div>
</section>

${offers.length ? `
<section class="section">
  <div class="wrap">
    <div class="section-head"><h2>عروض وخصومات</h2><a href="offers.html">كل العروض</a></div>
    <div class="list">${offers.map((i) => card(i)).join('')}</div>
  </div>
</section>` : ''}

<section class="section">
  <div class="wrap">
    <div class="section-head"><h2>المناطق</h2></div>
    <div class="chips">
      ${AREAS_ALL.map((a) => `<a class="chip" href="search.html?area=${encodeURIComponent(a)}">${esc(a)}${counts.byArea[a] ? ' (' + counts.byArea[a] + ')' : ''}</a>`).join('')}
    </div>
  </div>
</section>

<section class="section">
  <div class="wrap">
    <div class="form-card">
      <h2 style="font-size:17px">عندك نشاط في السويس؟</h2>
      <p class="muted" style="font-size:14px">أضف بيانات نشاطك مجاناً وهنراجعها وننشرها بصفحة كاملة فيها رقمك ومواعيدك وموقعك.</p>
      <a class="btn btn-call btn-block" href="submit.html">${icon('plus')} أضف نشاطك</a>
    </div>
  </div>
</section>`;

write('index.html', layout({
  title: `${SITE_NAME} — دليل الأنشطة والخدمات في السويس`,
  desc: 'دليل شامل لمطاعم وكافيهات السويس وعياداتها ومحلاتها وفنييها وقاعاتها وشركاتها، مع أرقام التواصل والمواعيد والعناوين.',
  canonical: SITE_URL + '/',
  page: 'home', active: 'home', body: homeBody,
  jsonld: {
    '@context': 'https://schema.org', '@type': 'WebSite', name: SITE_NAME, inLanguage: 'ar',
    url: SITE_URL + '/',
    potentialAction: { '@type': 'SearchAction', target: SITE_URL + '/search.html?q={q}', 'query-input': 'required name=q' }
  }
}));

/* ---------------- search ---------------- */
const searchBody = `
${demoBanner}
<section class="section" style="padding-top:16px">
  <div class="wrap">
    <h1 style="font-size:21px">بحث في الدليل</h1>
    <form class="filters" id="filters" role="search">
      <label hidden for="q">كلمة البحث</label>
      <input id="q" type="search" placeholder="اسم النشاط أو الخدمة" autocomplete="off">
      <div class="row">
        <label hidden for="f-cat">التصنيف</label>
        <select id="f-cat"><option value="">كل التصنيفات</option></select>
        <label hidden for="f-area">المنطقة</label>
        <select id="f-area"><option value="">كل المناطق</option></select>
      </div>
      <div class="row">
        <label hidden for="f-sub">التخصص</label>
        <select id="f-sub"><option value="">كل التخصصات</option></select>
        <button class="btn btn-ghost" type="button" id="reset">إلغاء الفلاتر</button>
      </div>
    </form>
    <div class="chips" id="active-filters" hidden></div>
    <div class="chips" id="cat-hits" hidden></div>
    <div class="result-bar"><span id="count">…</span></div>
    <div class="list" id="results"></div>
    <noscript><p class="muted">النتائج محتاجة تشغيل الجافاسكريبت. <a href="index.html">الرئيسية</a> فيها كل الأقسام.</p></noscript>
  </div>
</section>`;

write('search.html', layout({
  title: `بحث في ${SITE_NAME}`,
  desc: 'ابحث في دليل السويس بالاسم أو التصنيف أو المنطقة، وفلتر النتائج حسب التخصص والحي.',
  canonical: SITE_URL + '/search.html', page: 'search', active: 'search', body: searchBody
}));

/* ---------------- category pages ---------------- */
visibleCategories.filter((c) => c.slug !== 'offers').forEach((c) => {
  const rows = items.filter((i) => i.cat === c.name);
  const subs = [...new Set(rows.map((r) => r.sub).filter(Boolean))];
  write(`category/${c.slug}.html`, layout({
    title: `${c.label} في السويس — ${SITE_NAME}`,
    desc: `${rows.length} ${c.label} في السويس${subs.length ? ' (' + subs.join('، ') + ')' : ''} مع العناوين وأرقام التواصل ومواعيد العمل.`,
    canonical: `${SITE_URL}/category/${c.slug}.html`, page: 'category', active: 'cats', prefix: '../',
    body: `
${demoBanner}
<section class="section" style="padding-top:16px">
  <div class="wrap">
    <div class="breadcrumb"><a href="../index.html">الرئيسية</a> / ${esc(c.label)}</div>
    <h1 style="font-size:23px">${esc(c.label)} في ${esc(CITY)}</h1>
    <p class="muted"><span id="cat-count">${rows.length}</span> نشاط موثّق${subs.length ? ' · ' + esc(subs.join(' · ')) : ''}</p>
    <div class="chips" style="margin:12px 0">
      ${subs.map((s) => `<a class="chip" href="../search.html?cat=${encodeURIComponent(c.name)}&sub=${encodeURIComponent(s)}">${esc(s)}</a>`).join('')}
    </div>
    <div class="list" data-cat-list data-cat="${esc(c.name)}">${rows.map((i) => card(i, '../')).join('') || `<div class="empty"><p>لسه مفيش أنشطة منشورة في القسم ده.</p><p style="margin-top:6px"><a class="btn btn-call" href="../submit.html">أضف نشاطك هنا</a></p></div>`}</div>
  </div>
</section>`,
    jsonld: {
      '@context': 'https://schema.org', '@type': 'CollectionPage', name: `${c.label} في السويس`,
      url: `${SITE_URL}/category/${c.slug}.html`, inLanguage: 'ar',
      mainEntity: {
        '@type': 'ItemList', numberOfItems: rows.length,
        itemListElement: rows.slice(0, 20).map((r, n) => ({ '@type': 'ListItem', position: n + 1, name: r.name, url: `${SITE_URL}/business/${r.slug}.html` }))
      }
    }
  }));
});

/* ---------------- offers ---------------- */
const offerRows = items.filter((i) => i.offer);
write('offers.html', layout({
  title: `عروض وخصومات السويس — ${SITE_NAME}`,
  desc: `${offerRows.length} عرض وخصم من أنشطة السويس، محدّثة ومجمّعة في صفحة واحدة.`,
  canonical: SITE_URL + '/offers.html', page: 'offers', active: 'cats',
  body: `
${demoBanner}
<section class="section" style="padding-top:16px">
  <div class="wrap">
    <div class="breadcrumb"><a href="index.html">الرئيسية</a> / عروض وخصومات</div>
    <h1 style="font-size:23px">عروض وخصومات</h1>
    <p class="muted">${offerRows.length} عرض متاح الآن</p>
    <div class="list">${offerRows.map((i) => card(i)).join('') || '<div class="empty"><p>مفيش عروض منشورة حالياً.</p></div>'}</div>
  </div>
</section>`
}));

/* ---------------- business pages ---------------- */
items.filter((it) => !it.hidden).forEach((it) => {
  const related = items.filter((i) => !i.hidden && i.cat === it.cat && i.slug !== it.slug).slice(0, 3);
  const wa = it.wa || '';
  const socials = [
    it.website ? `<div class="info-row"><span class="k">الموقع</span><span class="v"><a href="${esc(it.website)}" rel="nofollow noopener" target="_blank">${esc(it.website.replace(/^https?:\/\//, ''))}</a></span></div>` : '',
    normFb(it.facebook) ? `<div class="info-row"><span class="k">فيسبوك</span><span class="v"><a href="${esc(normFb(it.facebook))}" rel="nofollow noopener" target="_blank">الصفحة</a></span></div>` : '',
    it.instagram ? `<div class="info-row"><span class="k">انستجرام</span><span class="v"><a href="${esc(it.instagram)}" rel="nofollow noopener" target="_blank">الحساب</a></span></div>` : '',
    it.tiktok ? `<div class="info-row"><span class="k">تيك توك</span><span class="v"><a href="${esc(it.tiktok)}" rel="nofollow noopener" target="_blank">الحساب</a></span></div>` : ''
  ].filter(Boolean).join('');

  write(`business/${it.slug}.html`, layout({
    title: `${it.name} — ${catLabel(it.cat) || 'نشاط'} في ${it.area || CITY} | ${SITE_NAME}`,
    desc: (it.desc || `${it.name} — ${catLabel(it.sub || it.cat)} في ${it.area || CITY}. العنوان ورقم التواصل ومواعيد العمل.`).slice(0, 158),
    canonical: `${SITE_URL}/business/${it.slug}.html`, page: 'business', active: '', prefix: '../',
    body: `
${demoBanner}
<section class="biz-hero">
  <div class="wrap" data-business-id="${esc(it.id)}">
    <div class="breadcrumb"><a href="../index.html">الرئيسية</a> / <a href="../search.html?cat=${encodeURIComponent(it.cat || '')}">${esc(catLabel(it.cat || ''))}</a>${it.sub && it.sub !== it.cat ? ' / ' + esc(it.sub) : ''}</div>
    <h1 class="biz-title">${esc(it.name)}</h1>
    <div class="biz-tags">
      ${it.featured ? '<span class="tag tag-offer">مميز</span>' : ''}
      ${it.demo ? '<span class="tag tag-demo">بيانات عينة</span>' : ''}
      ${it.area ? `<span class="tag tag-demo">${esc(it.area)}</span>` : ''}
    </div>
    <div class="actions">
      ${wa ? `<a class="btn btn-wa" href="${wa}" data-contact="wa" target="_blank" rel="noopener">${icon('wa')} واتساب</a>` : ''}
      ${it.phone ? `<a class="btn btn-call" href="tel:${esc(it.phone.replace(/\s/g, ''))}" data-contact="call">${icon('phone')} اتصل</a>` : ''}
      <button class="btn btn-ghost" type="button" id="share">${icon('globe')} شارك</button>
    </div>
  </div>
</section>

<section class="section" style="padding-top:14px">
  <div class="wrap">
    ${it.offer ? `<div class="offer-box"><h3>عرض حالي</h3><p style="margin:0">${esc(it.offer)}</p></div>` : ''}
    <div class="info">
      ${it.address ? `<div class="info-row"><span class="k">العنوان</span><span class="v">${esc(it.address)}</span></div>` : ''}
      ${it.area ? `<div class="info-row"><span class="k">المنطقة</span><span class="v">${esc(it.area)}</span></div>` : ''}
      ${it.hours ? `<div class="info-row"><span class="k">المواعيد</span><span class="v">${esc(it.hours)}</span></div>` : ''}
      ${it.phone ? `<div class="info-row"><span class="k">التواصل</span><span class="v" dir="ltr">${esc(it.phone)}</span></div>` : '<div class="info-row"><span class="k">التواصل</span><span class="v muted">الرقم مش معلن</span></div>'}
      ${socials}
    </div>
    ${it.branches ? `<h2 style="font-size:17px;margin-top:16px">الفروع (${it.branches.length})</h2>
    <div class="branches">
      ${it.branches.map((b, n) => `
        <div class="branch">
          <div class="branch-head"><span class="branch-n">${n + 1}</span><strong>${esc(b.area || b.name)}</strong></div>
          ${b.address ? `<p class="branch-line">${esc(b.address)}</p>` : ''}
          ${b.note ? `<p class="branch-line muted" style="font-size:12.5px">${esc(b.note)}</p>` : ''}
          ${b.sourced ? '<span class="tag tag-demo">مصدر إضافي</span>' : ''}
          ${b.phone ? `<p class="branch-line" dir="ltr">${esc(b.phone)}</p>` : ''}
          <div class="branch-actions">
            ${b.wa ? `<a class="btn btn-wa btn-sm" href="${esc(b.wa)}" data-contact="wa" rel="noopener">واتساب</a>` : ''}
            ${b.phone ? `<a class="btn btn-call btn-sm" href="tel:${esc(String(b.phone).replace(/\s/g, ''))}" data-contact="call">اتصل</a>` : ''}
            <a class="btn btn-ghost btn-sm" href="https://maps.google.com/?q=${encodeURIComponent(b.mapQuery || b.area || '')}" rel="nofollow noopener" target="_blank">الخريطة</a>
          </div>
        </div>`).join('')}
    </div>` : ''}
    ${it.desc ? `<h2 style="font-size:17px">عن النشاط</h2><p class="prose">${esc(it.desc)}</p>` : ''}
    <div id="share-box" hidden style="margin:14px 0">
      <label for="share-url" style="font-size:13px;color:var(--muted)">انسخ الرابط</label>
      <input id="share-url" readonly style="width:100%;font:inherit;padding:10px;border:1px solid var(--line);border-radius:10px">
    </div>
    <p class="source">مصدر البيانات: ${it.source ? `<a href="${esc(it.source)}" rel="nofollow noopener" target="_blank">الرابط</a>` : 'غير مذكور'} · تاريخ التحقق: ${esc(it.verified || 'غير محدد')}</p>
    ${related.length ? `<h2 style="font-size:17px;margin-top:18px">أنشطة قريبة</h2><div class="list">${related.map((r) => card(r, '../')).join('')}</div>` : ''}
  </div>
</section>`,
    jsonld: {
      '@context': 'https://schema.org', '@type': 'LocalBusiness', name: it.name,
      description: it.desc || undefined, telephone: it.phone || undefined,
      address: { '@type': 'PostalAddress', streetAddress: it.address || undefined, addressLocality: it.area || CITY, addressRegion: 'السويس', addressCountry: 'EG' },
      openingHours: it.hours || undefined, url: `${SITE_URL}/business/${it.slug}.html`,
      sameAs: [it.website, normFb(it.facebook), it.instagram, it.tiktok].filter(Boolean)
    }
  }));
});

/* ---------------- submit ---------------- */
write('submit.html', layout({
  title: `أضف نشاطك — ${SITE_NAME}`,
  desc: 'أضف بيانات نشاطك في دليل السويس مجاناً: الاسم والعنوان ورقم التواصل والمواعيد، وهنراجعها وننشرها.',
  canonical: SITE_URL + '/submit.html', page: 'submit', active: 'submit',
  body: `
<section class="section" style="padding-top:16px">
  <div class="wrap">
    <div class="breadcrumb"><a href="index.html">الرئيسية</a> / أضف نشاطك</div>
    <h1 style="font-size:23px">أضف نشاطك للدليل</h1>
    <p class="muted">املأ البيانات وهنراجعها قبل النشر. النشر مجاني في الفترة الحالية.</p>
    <form class="form-card" id="submit-form">
      <div class="field"><label for="s-cat">التصنيف الرئيسي *</label>
        <select id="s-cat" name="cat" required><option value="">اختار القسم</option>${categories.filter((c) => c.slug !== 'offers' && !isHiddenCat(c.slug)).map((c) => `<option>${esc(c.label)}</option>`).join('')}</select></div>
      <div class="field"><label for="s-name">اسم النشاط *</label><input id="s-name" name="name" required></div>
      <div class="field"><label for="s-address">العنوان</label><input id="s-address" name="address"></div>
      <div class="field"><label for="s-area">المنطقة</label>
        <select id="s-area" name="area">${DISTRICTS.map((a) => `<option>${esc(a)}</option>`).join('')}<optgroup label="مناطق ومدن السويس">${SUB_AREAS.map((a) => `<option>${esc(a)}</option>`).join('')}</optgroup></select></div>
      <div class="field"><label for="s-fb">صفحة الفيسبوك</label><input id="s-fb" name="facebook" inputmode="url"></div>
      <div class="field"><label for="s-wa">الواتساب</label><input id="s-wa" name="whatsapp" inputmode="tel" placeholder="01xxxxxxxxx"></div>
      <div class="field"><label for="s-phone">رقم الهاتف *</label><input id="s-phone" name="phone" inputmode="tel" required placeholder="01xxxxxxxxx"></div>
      <div class="hp" aria-hidden="true"><label for="s-company">الشركة</label><input id="s-company" name="company" tabindex="-1" autocomplete="off"></div>
      <button class="btn btn-call btn-block" type="submit">إرسال البيانات</button>
      <p class="form-status" id="submit-status" role="status"></p>
    </form>
  </div>
</section>`
}));

/* ---------------- admin ---------------- */
const editField = (name, label, type = 'text') => `<div class="field"><label for="e-${name}">${label}</label><input id="e-${name}" name="${name}" type="${type}"></div>`;
write('admin.html', layout({
  title: `لوحة التحكم — ${SITE_NAME}`, desc: 'لوحة إدارة دليل السويس.', canonical: SITE_URL + '/admin.html',
  page: 'admin', admin: true,
  body: `
<div class="admin-shell">
  <div id="admin-note" class="admin-note ok" hidden></div>

  <div id="view-login" class="admin-view">
    <div class="form-card login-card">
      <h1 style="font-size:20px">لوحة التحكم</h1>
      <p class="muted" style="font-size:13.5px">دخول الإدارة فقط.${MODE === 'static' ? ' (نسخة تجريبية: التعديلات محفوظة على المتصفح ده لوحده.)' : ''}</p>
      <form id="login-form">
        <div class="field"><label for="login-email">الإيميل</label><input id="login-email" type="email" autocomplete="username" required></div>
        <div class="field"><label for="login-pass">كلمة المرور</label><input id="login-pass" type="password" autocomplete="current-password" required></div>
        <button class="btn btn-call btn-block" type="submit">دخول</button>
        <p class="form-status err" id="login-err" role="alert" hidden></p>
        <p style="margin:10px 0 0;font-size:13px"><a href="#" id="forgot">نسيت كلمة المرور / تفعيل الحساب</a></p>
      </form>
    </div>
  </div>

  <div id="view-password" class="admin-view" hidden>
    <div class="form-card login-card">
      <h1 style="font-size:20px">تعيين كلمة المرور</h1>
      <p class="muted" style="font-size:13.5px">اختار كلمة مرور للوحة التحكم. هتدخل بيها بعد كده من صفحة الدخول.</p>
      <form id="pw-form">
        <div class="field"><label for="pw1">كلمة المرور الجديدة</label><input id="pw1" type="password" autocomplete="new-password" minlength="8" required></div>
        <div class="field"><label for="pw2">تأكيد كلمة المرور</label><input id="pw2" type="password" autocomplete="new-password" minlength="8" required></div>
        <button class="btn btn-call btn-block" type="submit">حفظ ودخول</button>
        <p class="form-status" id="pw-msg" role="status" hidden></p>
      </form>
    </div>
  </div>

  <div id="view-app" hidden>
    <div style="display:flex;justify-content:space-between;align-items:center;gap:10px">
      <h1 style="font-size:20px;margin:0">لوحة التحكم</h1>
      <div style="display:flex;align-items:center;gap:8px">
        <span class="muted" style="font-size:12.5px" id="admin-user"></span>
        <button class="mini" type="button" id="logout">خروج</button>
      </div>
    </div>
    <div class="admin-tabs">
      <button data-tab="listings" class="active">الأنشطة</button>
      <button data-tab="submissions">الطلبات</button>
      <button data-tab="import">استيراد CSV</button>
      <button data-tab="stats">الإحصائيات</button>
    </div>

    <div id="view-listings" class="admin-view">
      <div style="display:flex;gap:8px;margin-bottom:10px">
        <input id="admin-q" type="search" placeholder="بحث في الأنشطة" style="flex:1;font:inherit;padding:9px 12px;border:1px solid var(--line);border-radius:10px">
        <button class="btn btn-call" type="button" id="add-new" style="padding:9px 14px;font-size:14px">+ جديد</button>
      </div>
      <p class="muted" style="font-size:12.5px" id="listings-count"></p>
      <div class="table-wrap">
        <table><thead><tr><th>النشاط</th><th>المنطقة</th><th>التواصل</th><th>مميز</th><th></th></tr></thead>
        <tbody id="listings-body"></tbody></table>
      </div>
    </div>

    <div id="view-submissions" class="admin-view" hidden>
      <p class="muted" style="font-size:13px">طلبات أصحاب الأنشطة الواردة من صفحة "أضف نشاطك".</p>
      <div class="table-wrap"><table><thead><tr><th>الاسم</th><th>الرقم</th><th>المنطقة</th><th>الحالة</th><th></th></tr></thead>
      <tbody id="subs-body"></tbody></table></div>
    </div>

    <div id="view-import" class="admin-view" hidden>
      <p class="muted" style="font-size:13.5px">استيراد ملف CSV بنفس أعمدة ملف البيانات (اسم النشاط، التصنيف الرئيسي، التصنيف الفرعي، العنوان، المنطقة، رقم التواصل، المواعيد، الموقع، فيسبوك، انستجرام، تيك توك، الوصف، المصدر، تاريخ التحقق). إعادة استيراد نفس الملف مش بتكرر الصفوف.</p>
      <div class="form-card">
        <div class="field"><label for="csv-file">ملف CSV</label><input id="csv-file" type="file" accept=".csv,text/csv"></div>
        <div id="import-preview" hidden>
          <div id="import-summary" style="font-size:14px"></div>
          <button class="btn btn-call btn-block" type="button" id="import-apply">طبّق الاستيراد</button>
        </div>
      </div>
    </div>

    <div id="view-stats" class="admin-view" hidden>
      <div class="stat-grid">
        <div class="stat"><b id="stat-views">0</b><span>مشاهدة صفحة</span></div>
        <div class="stat"><b id="stat-contacts">0</b><span>ضغط واتساب</span></div>
        <div class="stat"><b id="stat-calls">0</b><span>ضغط اتصال</span></div>
      </div>
      <div class="table-wrap"><table><thead><tr><th>النشاط</th><th>مشاهدات</th><th>واتساب</th><th>اتصال</th></tr></thead>
      <tbody id="stats-body"></tbody></table></div>
      ${MODE === 'static' ? '<p class="muted" style="font-size:12.5px;margin-top:10px">في النسخة التجريبية الإحصائيات محفوظة على المتصفح ده بس. بعد ربط قاعدة البيانات بتتجمع لكل الزوار.</p>' : ''}
    </div>
  </div>
</div>

<dialog id="edit-dialog">
  <form class="form-card" id="edit-form" method="dialog">
    <h2 id="edit-title" style="font-size:17px">نشاط</h2>
    ${editField('name', 'الاسم')}
    ${editField('cat', 'التصنيف الرئيسي')}
    ${editField('sub', 'التصنيف الفرعي')}
    ${editField('area', 'المنطقة')}
    ${editField('address', 'العنوان')}
    ${editField('phone', 'رقم التواصل')}
    ${editField('hours', 'المواعيد')}
    ${editField('desc', 'الوصف')}
    ${editField('offer', 'العرض')}
    ${editField('website', 'الموقع')}
    <div class="field"><label><input type="checkbox" name="featured" style="width:auto"> نشاط مميز</label></div>
    <div class="dialog-actions">
      <button class="btn btn-ghost" type="button" onclick="document.getElementById('edit-dialog').close()">إلغاء</button>
      <button class="btn btn-call" type="submit">حفظ</button>
    </div>
  </form>
</dialog>`
}));

/* ---------------- 404 ---------------- */
write('404.html', layout({
  title: `صفحة غير موجودة — ${SITE_NAME}`, desc: 'الصفحة غير موجودة.', canonical: SITE_URL + '/404.html', page: '404', prefix: '/',
  body: `
<section class="section" style="padding-top:16px">
  <div class="wrap">
    <div id="nf">
      <h1 style="font-size:22px">الصفحة مش موجودة</h1>
      <p class="muted">يمكن الرابط قديم أو النشاط اتشال.</p>
      <a class="btn btn-call" href="/index.html">الرئيسية</a>
    </div>
    <div id="fb" hidden></div>
  </div>
</section>
`
}));

/* ---------------- assets & data ---------------- */
fs.cpSync(path.join(ROOT, 'src'), path.join(DIST, 'assets'), { recursive: true });
fs.mkdirSync(path.join(DIST, 'data'), { recursive: true });
fs.writeFileSync(path.join(DIST, 'data/businesses.json'), JSON.stringify(items.map((i) => ({ ...i, wa: i.wa || (i.phone ? '' : '') })), null, 0));
fs.writeFileSync(path.join(DIST, 'data/config.js'), `window.SD_CONFIG = ${JSON.stringify({
  mode: MODE, siteName: SITE_NAME, city: CITY, siteUrl: SITE_URL, base: '/',
  countryCode: '20',
  wa: '201032624248',
  categories: categories.filter((c) => !isHiddenCat(c.slug)).map((c) => ({ name: c.name, label: c.label, slug: c.slug, aliases: c.aliases || [] })),
  catLabels: CAT_LABELS,
  /* branch grouping travels with the config so runtime pages hide branch rows and show the count */
  hiddenIds: (JSON.parse(fs.readFileSync(path.join(ROOT, 'data/hidden.json'), 'utf8')).rows || []).map((r) => r.id),
  branchInfo: Object.fromEntries(items.filter((i) => i.branchCount || i.parentSlug).map((i) => [
    i.id,
    i.branchCount
      ? { count: i.branchCount, areas: i.branches.map((b) => b.area).filter(Boolean) }
      : { parent: (items.filter((p) => p.slug === i.parentSlug)[0] || {}).id || null }
  ])),
  supabase: { url: SB_URL, anonKey: SB_ANON }
}, null, 2)};`);

/* ---------------- PWA: manifest, icons, service worker, offline page ---------------- */
const ICON_DIR = path.join(ROOT, 'src/icons');
fs.mkdirSync(path.join(DIST, 'icons'), { recursive: true });
for (const f of fs.readdirSync(ICON_DIR)) fs.copyFileSync(path.join(ICON_DIR, f), path.join(DIST, 'icons', f));
/* sw.js is written at the very end, once the rest of the build exists, so its version
   can be a hash of the whole output: every deploy installs a fresh worker and drops the old cache */
write('manifest.webmanifest', JSON.stringify({
  name: 'دليل السويس',
  short_name: 'دليل السويس',
  description: 'دليل الأنشطة والخدمات في السويس',
  lang: 'ar', dir: 'rtl',
  start_url: '/index.html', scope: '/',
  display: 'standalone', orientation: 'portrait',
  background_color: '#f5f8fa', theme_color: '#0E5C7D',
  categories: ['business', 'lifestyle', 'travel'],
  icons: [
    { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
    { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
    { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
  ]
}, null, 2));

write('offline.html', layout({
  title: `مفيش اتصال — ${SITE_NAME}`, desc: 'الصفحة غير متاحة بدون إنترنت.', canonical: SITE_URL + '/offline.html',
  page: 'offline', prefix: '/',
  body: `
<section class="section" style="padding-top:28px">
  <div class="wrap">
    <h1 style="font-size:22px">مفيش اتصال بالإنترنت</h1>
    <p class="muted">الصفحة اللي طلبتها مش محفوظة على جهازك. جرّب تشغّل النت وتفتحها تاني.</p>
    <a class="btn btn-call" href="/index.html">الرئيسية</a>
  </div>
</section>`
}));

/* ---------------- sitemap / robots ---------------- */
const urls = ['/', '/search.html', '/offers.html', '/submit.html', ...visibleCategories.filter((c) => c.slug !== 'offers').map((c) => `/category/${c.slug}.html`), ...items.filter((i) => !i.hidden).map((i) => `/business/${i.slug}.html`)];
write('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((u) => `  <url><loc>${SITE_URL}${u}</loc><changefreq>weekly</changefreq><priority>${u === '/' ? '1.0' : u.startsWith('/business/') ? '0.7' : '0.8'}</priority></url>`).join('\n')}
</urlset>`);
write('robots.txt', `User-agent: *\nAllow: /\nDisallow: /admin.html\nSitemap: ${SITE_URL}/sitemap.xml\n`);

console.log(`built ${items.length} businesses, ${categories.length} categories, ${urls.length} urls, mode=${MODE} source=${DATA_SOURCE}`);


/* ---------------- secret owner link: requests queue + listings ----------------
   A passwordless admin surface at an unguessable path. The path segment is the gate; the
   token that authorises reads and writes can also ride in the URL fragment (#token) so it
   can be rotated without a redeploy. All access goes through SECURITY DEFINER functions
   that check the token server-side, so the browser holds no key beyond the public one.
   Nothing links here; the path is absent from the sitemap and robots.txt. */
const ADMIN_GATE = (() => {
  try { return JSON.parse(fs.readFileSync(path.join(ROOT, 'data/admin-secret.json'), 'utf8')).token; }
  catch (e) { console.error('admin secret missing: data/admin-secret.json'); process.exit(1); }
})();
if (!/^[a-z0-9]{32,64}$/.test(ADMIN_GATE)) { console.error('admin gate has an unexpected shape'); process.exit(1); }
fs.mkdirSync(path.join(DIST, ADMIN_GATE), { recursive: true });
write(`${ADMIN_GATE}/index.html`, `<!doctype html>
<html lang="ar" dir="rtl"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="robots" content="noindex, nofollow, noarchive">
<meta name="referrer" content="no-referrer">
<meta name="theme-color" content="#0E5C7D">
<title>إدارة دليل السويس</title>
<link rel="manifest" href="manifest.webmanifest">
<link rel="apple-touch-icon" href="/icons/apple-touch-icon.png?v=${ICON_HASH}">
<link rel="icon" href="/icons/favicon-32.png" sizes="32x32">
<style>
  :root { --blue:#093f5c; --mid:#0e5c7d; --ink:#0a1f33; --muted:#2f5875; --line:#d5dfe7; --gold:#c8102e; }
  * { box-sizing:border-box; }
  body { margin:0; background:#fff; color:var(--ink); font:16px/1.75 "IBM Plex Sans Arabic", system-ui, sans-serif; padding-bottom:28px; }
  header { background:var(--blue); color:#fff; padding:12px 14px 0; position:sticky; top:0; z-index:5; }
  header h1 { margin:0; font-size:17px; }
  header p { margin:2px 0 8px; font-size:12.5px; color:rgba(255,255,255,.78); }
  .tabs { display:flex; gap:6px; }
  .tabs button { background:rgba(255,255,255,.14); color:#fff; border:0; padding:9px 14px; border-radius:10px 10px 0 0; font-size:14.5px; }
  .tabs button.on { background:#fff; color:var(--blue); font-weight:700; }
  main { padding:12px 14px; max-width:720px; margin:0 auto; }
  .count { font-size:13.5px; color:var(--muted); margin:0 0 10px; }
  .card { border:1px solid var(--line); border-radius:14px; padding:12px; margin:0 0 12px; box-shadow:0 1px 2px rgba(10,31,51,.06),0 8px 20px rgba(10,31,51,.05); }
  .lk a { display: inline-block; font-size: 12.5px; color: #0d4a8f; margin: -4px 0 8px; }
  .lk .bad { display: inline-block; font-size: 12.5px; color: #b3261e; margin: -4px 0 8px; }
  .card h2 { margin:0 0 4px; font-size:16px; }
  .meta { font-size:12.5px; color:var(--muted); margin:0 0 8px; }
  label { display:block; font-size:12.5px; color:var(--muted); margin:8px 0 2px; }
  input, textarea, select { width:100%; font:inherit; font-size:15px; padding:9px 10px; border:1px solid var(--line); border-radius:10px; background:#fff; color:var(--ink); }
  textarea { min-height:64px; resize:vertical; }
  .row { display:flex; gap:8px; margin-top:12px; flex-wrap:wrap; }
  button { font:inherit; font-size:14.5px; padding:10px 12px; border-radius:11px; border:1px solid transparent; cursor:pointer; }
  .ok { background:var(--mid); color:#fff; flex:1; }
  .no { background:#fff; color:#a8322a; border-color:#e4c3bf; }
  .save { background:#fff; color:var(--mid); border-color:#bfd6e2; }
  .ghost { background:#fff; color:var(--ink); border-color:var(--line); }
  .msg { font-size:13px; color:var(--muted); margin:6px 0 0; }
  .empty { text-align:center; color:var(--muted); padding:36px 10px; }
  .chips { display:flex; gap:6px; flex-wrap:wrap; margin:0 0 8px; }
  .chip { font-size:11.5px; padding:2px 9px; border-radius:999px; background:#eef3f7; color:var(--muted); }
  .chip.pub { background:#e6f2ea; color:#1f6b45; }
  .chip.pend { background:#fbe9ec; color:#a50d24; }
  .chip.feat { background:#fbe9ec; color:var(--gold); }
  #logbox { border-top:1px solid var(--line); margin-top:26px; padding-top:14px; }
  #logbox h2 { font-size:13.5px; color:var(--muted); margin:0 0 6px; font-weight:600; }
  #opens { list-style:none; padding:0; margin:0; font-size:12.5px; color:var(--muted); }
  #opens li { padding:4px 0; border-bottom:1px solid #eef2f5; }
  #renew { background:#fff; color:#a8322a; border:1px solid #e4c3bf; margin-top:14px; }
  #newlink { word-break:break-all; font-size:13px; background:#f7f9fb; border:1px solid var(--line); border-radius:10px; padding:10px; margin-top:10px; }
  #q { margin-bottom:10px; }
  .fields { margin-top:6px; }
  .fields[hidden] { display:none; }
</style></head>
<body>
<header>
  <h1>إدارة دليل السويس</h1>
  <p>الطلبات الجديدة، وتعديل أي نشاط منشور.</p>
  <nav class="tabs"><button type="button" data-tab="queue" class="on">الطلبات</button><button type="button" data-tab="list">الأنشطة</button></nav>
</header>
<main>
  <section id="view-queue">
    <p class="count" id="count"></p>
    <div id="list"></div>
  </section>
  <section id="view-list" hidden>
    <input id="q" type="search" placeholder="ابحث بالاسم أو رقم التليفون" autocomplete="off">
    <p class="count" id="lcount"></p>
    <div id="rows"></div>
  </section>
  <section id="logbox" hidden>
    <h2>آخر مرات فتح الصفحة دي</h2>
    <ul id="opens"></ul>
    <button id="renew" type="button">تجديد الرابط</button>
    <p id="newlink" hidden></p>
  </section>
</main>
<script>
let TOKEN = (location.hash || '').replace(/^#/, '') || location.pathname.split('/').filter(Boolean)[0];
const API = ${JSON.stringify(SB_URL)};
const KEY = ${JSON.stringify(SB_ANON)};
const FIELDS = [['name_ar','اسم النشاط'],['phone','رقم الهاتف'],['whatsapp','الواتساب'],['facebook','صفحة الفيسبوك'],['area','المنطقة'],['address','العنوان']];
const normFb = ${normFb.toString()};
const waHref = ${waHref.toString()};
const CATS = ${JSON.stringify(categories.filter((c) => !isHiddenCat(c.slug)).map((c) => ({ id: c.id || '', label: c.label })))};
function catName(id) { const c = CATS.filter((x) => x.id === id)[0]; return c ? c.label : 'بدون قسم'; }
async function rpc(fn, body) {
  const r = await fetch(API + '/rest/v1/rpc/' + fn, {
    method: 'POST',
    headers: { apikey: KEY, Authorization: 'Bearer ' + KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
  const t = await r.text();
  if (!r.ok) throw new Error(t || r.status);
  return t ? JSON.parse(t) : null;
}
function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
function fp() {
  return [navigator.platform || '', screen.width + 'x' + screen.height,
    (Intl.DateTimeFormat().resolvedOptions().timeZone || ''), (navigator.userAgent || '').slice(0, 60)].join(' | ');
}
/* the stored link, made clickable, so a wrong or empty link is obvious at a glance */
function linkHtml(k, v) {
  if (k === 'facebook') {
    const u = normFb(v);
    if (u) return '<a href="' + u + '" target="_blank" rel="noopener">' + esc(u.replace('https://www.', '')) + '</a>';
    return v ? '<span class="bad">اللينك مش صح</span>' : '';
  }
  if (k === 'whatsapp') {
    const u = waHref(v);
    return u ? '<a href="' + u + '" target="_blank" rel="noopener">' + esc(u.replace('https://wa.me/', 'واتساب +')) + '</a>' : '';
  }
  return '';
}
function fieldsHtml(row) {
  return FIELDS.map(([k, label]) => '<label>' + label + '</label>' + (k === 'description'
    ? '<textarea data-k="' + k + '">' + esc(row[k]) + '</textarea>'
    : '<input data-k="' + k + '" value="' + esc(row[k]) + '">') + '<div class="lk">' + linkHtml(k, row[k]) + '</div>').join('');
}
function readFields(el) {
  const o = {}; el.querySelectorAll('[data-k]').forEach(i => o[i.dataset.k] = i.value.trim()); return o;
}
/* clean the two link fields before they are written back */
function normFields(f) {
  if (f.facebook) { const u = normFb(f.facebook); if (!u) throw new Error('لينك الفيسبوك مش صح'); f.facebook = u; }
  if (f.whatsapp) { const u = waHref(f.whatsapp); if (!u) throw new Error('رقم الواتساب مش صح'); f.whatsapp = u.replace('https://wa.me/', ''); }
  return f;
}

/* ---- طلبات جديدة ---- */
function queueCard(row) {
  const el = document.createElement('div');
  el.className = 'card';
  el.innerHTML = '<h2>' + esc(row.name_ar || 'بدون اسم') + '</h2>' +
    '<p class="muted" style="margin:0 0 8px">القسم: ' + esc(catName(row.category_id)) + ' · ' + esc((row.created_at || '').slice(0, 16).replace('T', ' ')) + '</p>' + fieldsHtml(row) +
    '<div class="row"><button class="ok" data-act="publish">قبول ونشر</button>' +
    '<button class="no" data-act="reject">رفض</button></div>' +
    '<div class="row"><button class="save" data-act="save">حفظ التعديلات</button></div>' +
    '<p class="msg" role="status"></p>';
  const msg = el.querySelector('.msg');
  el.querySelector('[data-act="publish"]').onclick = async () => {
    msg.textContent = '…';
    try { await rpc('admin_decide', { p_token: TOKEN, p_id: row.id, p_status: 'published' }); el.remove(); tallyQueue(); }
    catch (e) { msg.textContent = 'مشكلة: ' + e.message; }
  };
  el.querySelector('[data-act="reject"]').onclick = async () => {
    msg.textContent = '…';
    try { await rpc('admin_decide', { p_token: TOKEN, p_id: row.id, p_status: 'rejected' }); el.remove(); tallyQueue(); }
    catch (e) { msg.textContent = 'مشكلة: ' + e.message; }
  };
  el.querySelector('[data-act="save"]').onclick = async () => {
    msg.textContent = '…';
    try { await rpc('admin_update', { p_token: TOKEN, p_id: row.id, p_fields: normFields(readFields(el)) }); msg.textContent = 'تم الحفظ.'; }
    catch (e) { msg.textContent = 'مشكلة: ' + e.message; }
  };
  return el;
}
function tallyQueue() {
  const n = document.querySelectorAll('#list .card').length;
  document.getElementById('count').textContent = n ? (n + ' طلب مستني المراجعة') : '';
  if (!n) document.getElementById('list').innerHTML = '<div class="empty">مفيش طلبات جديدة.</div>';
}
async function loadQueue() {
  const box = document.getElementById('list');
  try {
    const rows = await rpc('admin_queue', { p_token: TOKEN, p_fp: fp(), p_ua: (navigator.userAgent || '').slice(0, 200) });
    if (rows === null) { box.innerHTML = '<div class="empty">الرابط ده مش شغّال.</div>'; return; }
    box.innerHTML = '';
    if (!rows.length) { box.innerHTML = '<div class="empty">مفيش طلبات جديدة.</div>'; return; }
    document.getElementById('count').textContent = rows.length + ' طلب مستني المراجعة';
    rows.forEach(r => box.appendChild(queueCard(r)));
  } catch (e) {
    box.innerHTML = '<div class="empty">مش قادر أجيب الطلبات: ' + esc(e.message) + '</div>';
  }
}

/* ---- الأنشطة ---- */
function listingCard(row) {
  const el = document.createElement('div');
  el.className = 'card';
  const chips = '<span class="chip ' + (row.status === 'published' ? 'pub' : row.status === 'pending' ? 'pend' : '') + '">' +
      ({ published: 'منشور', pending: 'قيد المراجعة', rejected: 'مرفوض' }[row.status] || row.status) + '</span>' +
    (row.is_featured ? '<span class="chip feat">مميّز</span>' : '');
  el.innerHTML = '<h2>' + esc(row.name_ar) + '</h2>' +
    '<p class="meta">' + esc(row.cat || '') + ' · ' + esc(row.area || '') + ' · ' + esc(row.phone || '') + '</p>' +
    '<div class="chips">' + chips + '</div>' +
    '<div class="fields" hidden>' + fieldsHtml(row) +
      '<label>الحالة</label><select data-k="status">' +
        ['published','pending','rejected'].map(s => '<option value="' + s + '"' + (row.status === s ? ' selected' : '') + '>' +
          ({ published: 'منشور', pending: 'قيد المراجعة', rejected: 'مرفوض' }[s]) + '</option>').join('') +
      '</select>' +
      '<label style="display:flex;align-items:center;gap:8px;margin-top:10px"><input type="checkbox" data-k="is_featured" style="width:auto"' + (row.is_featured ? ' checked' : '') + '> مميّز</label>' +
    '</div>' +
    '<div class="row"><button class="ghost" data-act="toggle">تعديل</button>' +
      '<button class="save" data-act="save" hidden>حفظ</button>' +
      '<button class="no" data-act="del">حذف</button></div>' +
    '<p class="msg" role="status"></p>';
  const msg = el.querySelector('.msg');
  const fields = el.querySelector('.fields');
  const saveBtn = el.querySelector('[data-act="save"]');
  el.querySelector('[data-act="toggle"]').onclick = () => {
    fields.hidden = !fields.hidden;
    saveBtn.hidden = fields.hidden;
    el.querySelector('[data-act="toggle"]').textContent = fields.hidden ? 'تعديل' : 'إلغاء';
  };
  saveBtn.onclick = async () => {
    msg.textContent = '…';
    const f = normFields(readFields(el));
    f.is_featured = el.querySelector('[data-k="is_featured"]').checked;
    try { await rpc('admin_listing_save', { p_token: TOKEN, p_id: row.id, p_fields: f }); msg.textContent = 'تم الحفظ.'; }
    catch (e) { msg.textContent = 'مشكلة: ' + e.message; }
  };
  el.querySelector('[data-act="del"]').onclick = async () => {
    if (!confirm('تحذف «' + row.name_ar + '» نهائي؟')) return;
    msg.textContent = '…';
    try { await rpc('admin_listing_delete', { p_token: TOKEN, p_id: row.id }); el.remove(); tallyListings(); }
    catch (e) { msg.textContent = 'مشكلة: ' + e.message; }
  };
  return el;
}
function tallyListings() {
  const n = document.querySelectorAll('#rows .card').length;
  document.getElementById('lcount').textContent = n ? (n + ' نشاط') : '';
  if (!n) document.getElementById('rows').innerHTML = '<div class="empty">مفيش نتايج.</div>';
}
let listTimer = null;
async function loadListings() {
  const box = document.getElementById('rows');
  const q = document.getElementById('q').value.trim();
  box.innerHTML = '<div class="empty">…</div>';
  try {
    const rows = await rpc('admin_listings', { p_token: TOKEN, p_q: q });
    if (rows === null) { box.innerHTML = '<div class="empty">الرابط ده مش شغّال.</div>'; return; }
    box.innerHTML = '';
    if (!rows.length) { box.innerHTML = '<div class="empty">مفيش نتايج.</div>'; return; }
    document.getElementById('lcount').textContent = rows.length + ' نشاط';
    rows.forEach(r => box.appendChild(listingCard(r)));
  } catch (e) {
    box.innerHTML = '<div class="empty">مش قادر أجيب الأنشطة: ' + esc(e.message) + '</div>';
  }
}

/* ---- tabs, log, renew ---- */
document.querySelectorAll('.tabs button').forEach(b => {
  b.onclick = () => {
    document.querySelectorAll('.tabs button').forEach(x => x.classList.toggle('on', x === b));
    const tab = b.dataset.tab;
    document.getElementById('view-queue').hidden = tab !== 'queue';
    document.getElementById('view-list').hidden = tab !== 'list';
    if (tab === 'list') loadListings();
  };
});
document.getElementById('q').oninput = () => { clearTimeout(listTimer); listTimer = setTimeout(loadListings, 350); };
async function loadLog() {
  const o = await rpc('admin_opens', { p_token: TOKEN }).catch(() => null);
  if (!o || !o.length) return;
  document.getElementById('logbox').hidden = false;
  document.getElementById('opens').innerHTML = o.map(r =>
    '<li>' + esc(new Date(r.at).toLocaleString('ar-EG')) + ' — ' + esc(r.fp || '') + '</li>').join('');
}
document.getElementById('renew').onclick = async () => {
  const box = document.getElementById('newlink');
  try {
    const nt = await rpc('admin_renew', { p_token: TOKEN });
    if (!nt) { box.hidden = false; box.textContent = 'الرابط الحالي مش صالح، مش قادر أجدده.'; return; }
    TOKEN = nt;
    const url = location.origin + location.pathname + '#' + nt;
    history.replaceState(null, '', location.pathname + '#' + nt);
    box.hidden = false;
    box.textContent = 'الرابط الجديد (القديم وقف): ' + url;
  } catch (e) {
    box.hidden = false;
    box.textContent = 'مشكلة: ' + e.message;
  }
};
loadQueue();
loadLog();
</script>
</body></html>`);

write(`${ADMIN_GATE}/manifest.webmanifest`, JSON.stringify({
  name: 'إدارة دليل السويس',
  short_name: 'إدارة الدليل',
  start_url: `/${ADMIN_GATE}/index.html`,
  scope: `/${ADMIN_GATE}/`,
  display: 'standalone',
  orientation: 'portrait',
  background_color: '#ffffff',
  theme_color: '#0E5C7D',
  lang: 'ar', dir: 'rtl',
  icons: [
    { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
    { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
    { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
  ]
}, null, 2));
console.log(`admin review link: ${SITE_URL}/${ADMIN_GATE}/`);

/* ---------------- service worker, versioned by the whole build ----------------
   The cache name and the worker bytes change whenever anything in dist changes, so a
   deploy is picked up on the next open instead of being masked by an old cache. */
const buildFiles = [];
(function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p);
    else if (path.basename(p) !== 'sw.js') buildFiles.push(p);
  }
})(DIST);
const buildHash = createHash('sha1');
buildFiles.sort().forEach((f) => {
  buildHash.update(f.slice(DIST.length) + ':' + createHash('sha1').update(fs.readFileSync(f)).digest('hex') + '|');
});
const BUILD_ID = buildHash.digest('hex').slice(0, 10);
write('sw.js', fs.readFileSync(path.join(ROOT, 'src/sw.js'), 'utf8').replace('__BUILD__', BUILD_ID));
console.log('service worker version: sd-' + BUILD_ID);
