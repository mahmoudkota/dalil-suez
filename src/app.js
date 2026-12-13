/* Public page behaviour: search, filters, contact tracking, submission form. */
(function () {
  'use strict';
  var S = window.SDStore, A = window.SDArabic, SEARCH = window.SDSearch;
  var page = document.body.getAttribute('data-page');

  function el(sel, root) { return (root || document).querySelector(sel); }
  function els(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function esc(s) {
    return String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function card(it) {
    var tags = [];
    if (it.offer) tags.push('<span class="tag tag-offer">عرض</span>');
    if (it.demo) tags.push('<span class="tag tag-demo">عينة</span>');
    return '<a class="biz-card" href="' + (page === 'search' || page === 'offers' ? '' : '../') + 'business/' + it.slug + '.html" data-slug="' + esc(it.slug) + '">' +
      '<div class="biz-main">' +
        '<h3 class="biz-name">' + esc(it.name) + '</h3>' +
        '<p class="biz-meta">' + esc(it.sub || it.cat || '') + (it.area ? ' · ' + esc(it.area) : '') + '</p>' +
        (it.branchCount ? '<p class="biz-meta">' + it.branchCount + ' فروع' + (it.branchAreas && it.branchAreas.length ? ' · ' + esc(it.branchAreas.join(' · ')) : '') + '</p>' : '') +
        (it.desc ? '<p class="biz-desc">' + esc(it.desc) + '</p>' : '') +
        (it.offer ? '<p class="biz-offer">' + esc(it.offer) + '</p>' : '') +
      '</div>' +
      '<div class="biz-side">' + tags.join('') +
        (it.phone ? '<span class="biz-phone">' + esc(it.phone) + '</span>' : '<span class="biz-phone muted">بدون رقم معلن</span>') +
      '</div>' +
    '</a>';
  }

  function emptyState(msg) {
    return '<div class="empty"><p>' + esc(msg) + '</p><a class="btn btn-ghost" href="index.html">رجوع للرئيسية</a></div>';
  }

  /* ---------- search page ---------- */
  function initSearch() {
    var params = new URLSearchParams(location.search);
    var state = {
      q: params.get('q') || '',
      cat: params.get('cat') || '',
      sub: params.get('sub') || '',
      area: params.get('area') || '',
      sort: params.get('sort') || ''
    };
    var qInput = el('#q'), catSel = el('#f-cat'), areaSel = el('#f-area'), subSel = el('#f-sub');
    if (qInput) qInput.value = state.q;

    S.all().then(function (items) {
      var counts = SEARCH.counts(items);
      if (catSel) {
        var cats = Object.keys(counts.byCat).sort();
        catSel.innerHTML = '<option value="">كل التصنيفات</option>' + cats.map(function (c) {
          return '<option value="' + esc(c) + '"' + (c === state.cat ? ' selected' : '') + '>' + esc(c) + ' (' + counts.byCat[c] + ')</option>';
        }).join('');
      }
      if (areaSel) {
        var areas = Object.keys(counts.byArea).sort();
        areaSel.innerHTML = '<option value="">كل المناطق</option>' + areas.map(function (a) {
          return '<option value="' + esc(a) + '"' + (a === state.area ? ' selected' : '') + '>' + esc(a) + '</option>';
        }).join('');
      }
      render();

      function render() {
        if (subSel) {
          var subs = {};
          items.forEach(function (it) {
            if ((!state.cat || it.cat === state.cat) && it.sub) subs[it.sub] = true;
          });
          var keys = Object.keys(subs).sort();
          subSel.innerHTML = '<option value="">كل التخصصات</option>' + keys.map(function (s) {
            return '<option value="' + esc(s) + '"' + (s === state.sub ? ' selected' : '') + '>' + esc(s) + '</option>';
          }).join('');
          subSel.parentNode.hidden = keys.length === 0;
        }
        var rows = SEARCH.filter(items, state);
        var catHits = SEARCH.matchCategories((window.SD_CONFIG || {}).categories, state.q);
        var catBox = el('#cat-hits');
        if (catBox) {
          if (catHits.length) {
            catBox.innerHTML = '<p class="muted" style="font-size:13px;margin:0 0 6px">أقسام مطابقة</p>' +
              catHits.map(function (c) {
                return '<a class="chip" href="search.html?cat=' + encodeURIComponent(c.name) + '">' + esc(c.label || c.name) + '</a>';
              }).join('');
            catBox.hidden = false;
          } else { catBox.hidden = true; catBox.innerHTML = ''; }
        }
        var list = el('#results');
        var count = el('#count');
        if (count) count.textContent = rows.length ? rows.length + ' نتيجة' : 'لا نتائج';
        if (list) {
          list.innerHTML = rows.length ? rows.map(card).join('') : emptyState('مفيش نتائج مطابقة. جرّب كلمة أوسع أو شيل الفلاتر.');
          list.classList.toggle('single', rows.length === 1);
          list.classList.toggle('odd', rows.length > 1 && rows.length % 2 === 1);
        }
        var active = el('#active-filters');
        if (active) {
          var chips = [];
          if (state.q) chips.push(chip('بحث: ' + state.q, 'q'));
          if (state.cat) chips.push(chip(state.cat, 'cat'));
          if (state.sub) chips.push(chip(state.sub, 'sub'));
          if (state.area) chips.push(chip(state.area, 'area'));
          active.innerHTML = chips.join('');
          active.hidden = chips.length === 0;
        }
        var url = new URLSearchParams();
        ['q', 'cat', 'sub', 'area', 'sort'].forEach(function (k) { if (state[k]) url.set(k, state[k]); });
        history.replaceState(null, '', location.pathname + (url.toString() ? '?' + url.toString() : ''));
      }

      function chip(label, key) {
        return '<button type="button" class="chip" data-clear="' + key + '">' + esc(label) + ' <span aria-hidden="true">×</span></button>';
      }

      function onChange() {
        state.q = qInput ? qInput.value.trim() : '';
        state.cat = catSel ? catSel.value : '';
        state.area = areaSel ? areaSel.value : '';
        state.sub = subSel ? subSel.value : '';
        render();
      }

      ['#q', '#f-cat', '#f-area', '#f-sub'].forEach(function (sel) {
        var node = el(sel);
        if (node) {
          node.addEventListener(sel === '#q' ? 'input' : 'change', function () {
            if (sel === '#f-cat') state.sub = '';
            onChange();
          });
        }
      });
      var form = el('#filters');
      if (form) form.addEventListener('submit', function (e) { e.preventDefault(); onChange(); });
      var reset = el('#reset');
      if (reset) reset.addEventListener('click', function () {
        state = { q: '', cat: '', sub: '', area: '', sort: '' };
        if (qInput) qInput.value = '';
        if (catSel) catSel.value = '';
        if (areaSel) areaSel.value = '';
        render();
      });
      var active = el('#active-filters');
      if (active) active.addEventListener('click', function (e) {
        var b = e.target.closest('[data-clear]');
        if (!b) return;
        state[b.getAttribute('data-clear')] = '';
        if (b.getAttribute('data-clear') === 'cat') state.sub = '';
        if (qInput) qInput.value = state.q;
        if (catSel) catSel.value = state.cat;
        if (areaSel) areaSel.value = state.area;
        render();
      });
    });
  }

  /* ---------- business page ---------- */
  function initBusiness() {
    var root = el('[data-business-id]');
    if (!root) return;
    var id = root.getAttribute('data-business-id');
    S.track('view', id);

    els('[data-contact]').forEach(function (b) {
      b.addEventListener('click', function () {
        S.track(b.getAttribute('data-contact') === 'call' ? 'call' : 'contact', id);
      });
    });
    var share = el('#share');
    if (share) share.addEventListener('click', function () {
      var url = location.href;
      if (navigator.share) { navigator.share({ title: document.title, url: url }).catch(function () {}); return; }
      var box = el('#share-box');
      if (box) { box.hidden = false; box.querySelector('input').value = url; box.querySelector('input').select(); }
    });
  }

  /* ---------- home search box ---------- */
  function initHome() {
    var form = el('#home-search');
    if (form) form.addEventListener('submit', function (e) {
      e.preventDefault();
      var q = el('#home-q').value.trim();
      var p = new URLSearchParams();
      if (q) p.set('q', q);
      location.href = 'search.html' + (p.toString() ? '?' + p.toString() : '');
    });
    els('[data-cat-link]').forEach(function (a) {
      a.addEventListener('click', function () { /* plain navigation */ });
    });
  }

  /* Egyptian mobile: 010/011/012/015 + 8 digits. Accepts +20, 0020, spaces and dashes. */
  /* the visitor types a link however they have it; it is stored as one clean page URL,
     and anything that is not a Facebook page is rejected so the form can say so */
  function normFb(raw) {
    var s = String(raw == null ? '' : raw).trim().replace(/\s+/g, '');
    if (!s) return '';
    var rest = null;
    var m = s.match(/^(?:https?:\/\/)?(?:[a-z]{2,3}\.)?(?:www\.|m\.|web\.|mobile\.)?(?:facebook\.com|fb\.com|fb\.me|facebook\.me)\/(.+)$/i);
    if (m) rest = m[1];
    else if (/^@?[A-Za-z0-9._-]{3,}$/.test(s) && !/\.[a-z]{2,4}$/i.test(s)) rest = s;
    else return null;
    rest = rest.replace(/^@/, '');
    if (!/^profile\.php\?/i.test(rest)) rest = rest.split('?')[0].split('#')[0];
    rest = rest.replace(/\/+$/, '');
    if (!rest || !/^[A-Za-z0-9._\-/?=&%]+$/.test(rest)) return null;
    return 'https://www.facebook.com/' + rest;
  }

  function normalizePhone(raw) {
    var d = String(raw || '').replace(/[^0-9+]/g, '');
    d = d.replace(/^\+?20/, '').replace(/^0+/, '');
    if (!/^1[0125][0-9]{8}$/.test(d)) return '';
    return '0' + d;
  }

  /* ---------- category pages: live rows ----------
     The page is built from the database at deploy time, so a listing approved a minute ago
     is not in the baked HTML. Re-render from the live API on load so approving a submission
     is the whole job. Falls back silently to the baked list if the request fails. */
  function initCategoryLive() {
    var list = el('[data-cat-list]');
    if (!list || (window.SD_CONFIG || {}).mode !== 'supabase') return;
    var cat = list.getAttribute('data-cat');
    S.all().then(function (items) {
      var rows = items.filter(function (i) { return i.cat === cat && !i.hidden; });
      if (!rows.length) return;
      list.innerHTML = rows.map(card).join('');
      var c = el('#cat-count');
      if (c) c.textContent = rows.length;
    }).catch(function () {});
  }

  /* ---------- submission form ---------- */
  function initSubmit() {
    var form = el('#submit-form');
    if (!form) return;
    var status = el('#submit-status');
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var data = {};
      new FormData(form).forEach(function (v, k) { data[k] = String(v).trim(); });
      function fail(msg) {
        status.textContent = msg;
        status.className = 'form-status err';
      }
      if (!data.name || !data.phone) { fail('اسم النشاط ورقم الهاتف مطلوبين.'); return; }
      if (!data.cat) { fail('اختار التصنيف الرئيسي.'); return; }
      // honeypot: a real person never sees this field, so a filled one is a bot.
      // Pretend it worked so the bot does not retry with a different shape.
      if (data.company) {
        form.reset();
        status.className = 'form-status ok';
        status.textContent = 'تم استلام بياناتك. هنراجعها وننشرها بعد التحقق.';
        return;
      }
      var phone = normalizePhone(data.phone);
      if (!phone) { fail('رقم الهاتف مش صح. اكتبه ١١ رقم يبدأ بـ 010 أو 011 أو 012 أو 015.'); return; }
      data.phone = phone;
      if (data.whatsapp) {
        var wa = normalizePhone(data.whatsapp);
        if (!wa) { fail('رقم الواتساب مش صح. اكتبه ١١ رقم يبدأ بـ 010 أو 011 أو 012 أو 015، أو سيب الخانة فاضية.'); return; }
        data.whatsapp = '20' + wa.slice(1);
      }
      if (data.facebook) {
        var fb = normFb(data.facebook);
        if (!fb) { fail('لينك الفيسبوك مش صح. اكتب صفحتك زي facebook.com/اسم-الصفحة، أو سيب الخانة فاضية.'); return; }
        data.facebook = fb;
      }
      status.textContent = 'جاري الإرسال…';
      status.className = 'form-status';
      /* the success line only appears when the row was really saved; anything else
         hands the submission to WhatsApp so the owner still receives it */
      function fallback() {
        var cfg = window.SD_CONFIG || {};
        var num = cfg.wa || '201032624248';
        var lines = ['طلب إضافة نشاط على دليل السويس',
          'الاسم: ' + data.name,
          data.cat ? 'القسم: ' + data.cat : '',
          data.area ? 'المنطقة: ' + data.area : '',
          data.address ? 'العنوان: ' + data.address : '',
          data.facebook ? 'فيسبوك: ' + data.facebook : '',
          'الهاتف: ' + data.phone,
          data.whatsapp ? 'واتساب: ' + data.whatsapp : ''].filter(Boolean).join('\n');
        status.className = 'form-status err';
        status.textContent = 'مقدرناش نسجّل الطلب دلوقتي. ابعت بياناتك على واتساب وهنضيفها بإيدينا.';
        var a = document.createElement('a');
        a.className = 'btn btn-wa';
        a.href = 'https://wa.me/' + num + '?text=' + encodeURIComponent(lines);
        a.target = '_blank'; a.rel = 'noopener';
        a.textContent = 'ابعت على واتساب';
        a.style.marginTop = '8px';
        status.appendChild(document.createElement('br'));
        status.appendChild(a);
      }
      S.submit(data).then(function (res) {
        if (!res || !res.ok || res.local) { fallback(); return; }
        form.reset();
        status.className = 'form-status ok';
        status.textContent = 'تم استلام بياناتك. هنراجعها وننشرها بعد التحقق.';
      }).catch(function () { fallback(); });
    });
  }

  /* ---------- header search ---------- */
  function initHeader() {
    var f = el('#top-search');
    if (f) f.addEventListener('submit', function (e) {
      e.preventDefault();
      var q = el('#top-q').value.trim();
      location.href = (document.body.getAttribute('data-prefix') || '') + 'search.html' + (q ? '?q=' + encodeURIComponent(q) : '');
    });
  }

  /* ---------- install prompt ---------- */
  function initInstall() {
    var block = el('#install-block');
    if (!block) return;
    var KEY = 'sd-install-dismissed';
    var DAY = 86400000;
    var DISMISS_DAYS = 7;
    var isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    var isMobile = /Android|iPhone|iPad|iPod|Mobile|Windows Phone|IEMobile|Opera Mini/i.test(navigator.userAgent) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    var deferred = null;
    var dismissed = 0;
    try { dismissed = Number(localStorage.getItem(KEY) || 0); } catch (e) {}
    var go = el('#install-go'), steps = el('#install-steps'), later = el('#install-later');
    var stepsAndroid = el('#install-steps-android');

    function standalone() {
      return (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) ||
        window.navigator.standalone === true;
    }
    /* Shown on any phone browser that is not already running the installed app.
       It does not wait for beforeinstallprompt: that event can be a whole visit late,
       and it never fires in a plain tab on a phone that already has the app, which is
       exactly when a visitor goes looking for the button. The click picks the best
       route it actually has (native prompt, iOS share sheet, or the browser menu). */
    function render() {
      var hidden = standalone() || !isMobile ||
        (dismissed > 0 && Date.now() - dismissed < DISMISS_DAYS * DAY);
      block.hidden = hidden;
    }
    window.addEventListener('beforeinstallprompt', function (e) {
      e.preventDefault();
      deferred = e;
      render();
    });
    window.addEventListener('appinstalled', function () { block.hidden = true; });
    if (go) go.addEventListener('click', function () {
      if (deferred && !isIOS) {
        deferred.prompt();
        deferred.userChoice.then(function () { deferred = null; block.hidden = true; });
        return;
      }
      var panel = isIOS ? steps : stepsAndroid;
      var other = isIOS ? stepsAndroid : steps;
      if (other) other.hidden = true;
      panel.hidden = !panel.hidden;
    });
    if (later) later.addEventListener('click', function () {
      dismissed = Date.now();
      try { localStorage.setItem(KEY, String(dismissed)); } catch (e) {}
      render();
    });
    render();
    window.sdInstall = { render: render };
  }

  document.addEventListener('DOMContentLoaded', function () {
    initHeader();
    initInstall();
    if (page === 'search') initSearch();
    if (page === 'business') initBusiness();
    if (page === 'home') initHome();
    if (page === 'submit') initSubmit();
    if (page === 'category') initCategoryLive();
  });
})();
