/* Admin dashboard: listings, submissions, CSV import, stats. */
(function () {
  'use strict';
  var S = window.SDStore, CSV = window.SDCSV, A = window.SDArabic;
  function catLabel(n) { var m = (window.SD_CONFIG && window.SD_CONFIG.catLabels) || {}; return m[slugOf(n)] || n || ''; }
  function slugOf(n) { var cs = (window.SD_CONFIG && window.SD_CONFIG.categories) || []; for (var i = 0; i < cs.length; i++) if (cs[i].name === n) return cs[i].slug; return ''; }
  var el = function (s, r) { return (r || document).querySelector(s); };
  var els = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var esc = function (s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };
  var items = [];
  var tab = 'listings';

  function show(id) { els('.admin-view').forEach(function (v) { v.hidden = v.id !== id; }); }
  function note(msg, kind) {
    var n = el('#admin-note');
    if (!n) return;
    n.textContent = msg;
    n.className = 'admin-note ' + (kind || 'ok');
    n.hidden = false;
    clearTimeout(note._t);
    note._t = setTimeout(function () { n.hidden = true; }, 6000);
  }

  function boot() {
    S.auth.fromUrl().then(function (res) {
      if (res && res.session) return askPassword();
      if (res && res.error) {
        el('#login-err').textContent = res.error === 'pkce'
          ? 'الرابط محتاج يتفتح من نفس المتصفح اللي طلبته منه. اطلب رابط جديد من هنا.'
          : 'الرابط غير صالح أو انتهت صلاحيته، اطلب رابط جديد.';
        el('#login-err').hidden = false;
      }
      var sess = S.auth.session();
      if (!sess) return show('view-login');
      /* verify a stored session before trusting it */
      return S.auth.me().then(function (u) {
        if (u) return enter(sess);
        S.auth.signOut();
        show('view-login');
      });
    }).catch(function () { show('view-login'); });
  }

  /* recovery / invite link: the person sets a password, then lands on the dashboard */
  function askPassword() {
    el('#view-login').hidden = true;
    el('#view-app').hidden = true;
    var v = el('#view-password');
    v.hidden = false;
    el('#pw-msg').hidden = true;
  }

  function enter(sess) {
    el('#admin-user').textContent = sess.email || '';
    el('#view-login').hidden = true;
    el('#view-app').hidden = false;
    show('view-listings');
    load();
  }

  function load() {
    return (S.adminAll ? S.adminAll() : S.all()).then(function (rows) {
      items = rows;
      renderListings();
      return S.stats();
    }).then(function (st) {
      renderStats(st);
    }).catch(function (e) { note('خطأ في التحميل: ' + e.message, 'err'); });
  }

  function renderListings() {
    var q = (el('#admin-q') && el('#admin-q').value || '').trim();
    var rows = window.SDSearch.filter(items, { q: q, sort: 'name' });
    el('#listings-count').textContent = rows.length + ' من ' + items.length;
    el('#listings-body').innerHTML = rows.map(function (it) {
      return '<tr data-id="' + esc(it.id) + '">' +
        '<td class="c-name"><strong>' + esc(it.name) + '</strong><div class="c-sub">' + esc(catLabel(it.cat || '')) + (it.sub ? ' / ' + esc(it.sub) : '') + '</div></td>' +
        '<td data-label="المنطقة">' + esc(it.area || '—') + '</td>' +
        '<td dir="ltr" data-label="التواصل">' + esc(it.phone || '—') + '</td>' +
        '<td data-label="مميز">' + (it.featured ? '<span class="pill on">مميز</span>' : '<span class="pill">—</span>') + '</td>' +
        '<td class="c-actions">' +
          '<button type="button" class="mini" data-act="feature">' + (it.featured ? 'إلغاء التمييز' : 'تمييز') + '</button>' +
          '<button type="button" class="mini" data-act="edit">تعديل</button>' +
          '<button type="button" class="mini danger" data-act="del">حذف</button>' +
        '</td></tr>';
    }).join('');
  }

  function renderStats(st) {
    el('#stat-views').textContent = st.total.views;
    el('#stat-contacts').textContent = st.total.contacts;
    el('#stat-calls').textContent = st.total.calls || 0;
    var rows = items.map(function (it) {
      var s = st.by[it.id] || { views: 0, contacts: 0, calls: 0 };
      return { it: it, s: s };
    }).sort(function (a, b) { return (b.s.views + b.s.contacts * 3) - (a.s.views + a.s.contacts * 3); });
    el('#stats-body').innerHTML = rows.slice(0, 50).map(function (r) {
      return '<tr><td class="c-name">' + esc(r.it.name) + '</td><td data-label="مشاهدات">' + r.s.views + '</td><td data-label="واتساب">' + r.s.contacts + '</td><td data-label="اتصال">' + r.s.calls + '</td></tr>';
    }).join('') || '<tr><td colspan="4">لا بيانات بعد.</td></tr>';
  }

  function renderSubs() {
    S.pending().then(function (subs) {
      el('#subs-body').innerHTML = (subs || []).length ? subs.map(function (s) {
        return '<tr data-sid="' + esc(s.id) + '"><td class="c-name">' + esc(s.name || '') + '</td><td dir="ltr" data-label="الرقم">' + esc(s.phone || '') + '</td>' +
          '<td data-label="المنطقة">' + esc(s.area || '') + '</td><td data-label="الحالة">' + esc({ pending: 'قيد المراجعة', published: 'منشور', rejected: 'مرفوض' }[s.status || 'pending'] || s.status) + '</td>' +
          '<td><button type="button" class="mini" data-act="approve">قبول ونشر</button>' +
          '<button type="button" class="mini danger" data-act="reject">رفض</button></td></tr>';
      }).join('') : '<tr><td colspan="5">لا طلبات جديدة.</td></tr>';
    });
  }

  function editDialog(it) {
    var d = el('#edit-dialog');
    var f = el('#edit-form');
    f.reset();
    f.dataset.id = it ? it.id : '';
    el('#edit-title').textContent = it ? 'تعديل: ' + it.name : 'نشاط جديد';
    if (it) {
      ['name', 'cat', 'sub', 'address', 'area', 'phone', 'hours', 'website', 'facebook', 'instagram', 'tiktok', 'desc', 'source', 'verified', 'offer'].forEach(function (k) {
        if (f.elements[k]) f.elements[k].value = it[k] || '';
      });
      f.elements.featured.checked = !!it.featured;
    }
    if (d.showModal) d.showModal(); else d.hidden = false;
  }

  function bind() {
    el('#login-form').addEventListener('submit', function (e) {
      e.preventDefault();
      var email = el('#login-email').value.trim();
      var pw = el('#login-pass').value;
      S.auth.signIn(email, pw).then(function (sess) {
        el('#login-err').hidden = true;
        enter(sess);
      }).catch(function (err) {
        el('#login-err').textContent = err.message || 'تعذر الدخول';
        el('#login-err').hidden = false;
      });
    });

    var pwForm = el('#pw-form');
    if (pwForm) pwForm.addEventListener('submit', function (e) {
      e.preventDefault();
      var p1 = el('#pw1').value, p2 = el('#pw2').value;
      var msg = el('#pw-msg');
      msg.hidden = false;
      msg.className = 'form-status';
      if (p1.length < 8) { msg.className = 'form-status err'; msg.textContent = 'كلمة المرور لازم ٨ حروف على الأقل.'; return; }
      if (p1 !== p2) { msg.className = 'form-status err'; msg.textContent = 'الكلمتين مش متطابقتين.'; return; }
      msg.textContent = 'جاري الحفظ…';
      S.auth.setPassword(p1).then(function () {
        msg.className = 'form-status ok';
        msg.textContent = 'تم حفظ كلمة المرور. جاري الدخول…';
        el('#view-password').hidden = true;
        var sess = S.auth.session();
        enter(sess || { email: '' });
      }).catch(function (err) {
        msg.className = 'form-status err';
        msg.textContent = err.message;
      });
    });

    var forgot = el('#forgot');
    if (forgot) forgot.addEventListener('click', function (e) {
      e.preventDefault();
      var email = el('#login-email').value.trim();
      if (!email) { note('اكتب الإيميل الأول.', 'err'); return; }
      S.auth.recover(email).then(function () {
        el('#login-err').textContent = 'بعتنالك إيميل لإعادة تعيين كلمة المرور على ' + email;
        el('#login-err').className = 'form-status ok';
        el('#login-err').hidden = false;
      }).catch(function (err) {
        el('#login-err').textContent = err.message;
        el('#login-err').hidden = false;
      });
    });

    el('#logout').addEventListener('click', function () {
      S.auth.signOut();
      location.reload();
    });

    els('[data-tab]').forEach(function (b) {
      b.addEventListener('click', function () {
        tab = b.getAttribute('data-tab');
        els('[data-tab]').forEach(function (x) { x.classList.toggle('active', x === b); });
        show('view-' + tab);
        if (tab === 'submissions') renderSubs();
        if (tab === 'stats') load();
      });
    });

    el('#admin-q').addEventListener('input', renderListings);
    el('#add-new').addEventListener('click', function () { editDialog(null); });

    el('#listings-body').addEventListener('click', function (e) {
      var b = e.target.closest('button[data-act]');
      if (!b) return;
      var tr = b.closest('tr');
      var id = tr.getAttribute('data-id');
      var it = items.filter(function (x) { return String(x.id) === String(id); })[0];
      if (!it) return;
      if (b.getAttribute('data-act') === 'feature') {
        it.featured = !it.featured;
        S.save(items).then(function () { renderListings(); note('تم تحديث التمييز.'); });
      } else if (b.getAttribute('data-act') === 'edit') {
        editDialog(it);
      } else if (b.getAttribute('data-act') === 'del') {
        if (!confirm('حذف ' + it.name + '؟')) return;
        S.remove(id).then(function () { return S.all(); }).then(function (rows) {
          items = rows; renderListings(); note('تم الحذف.');
        });
      }
    });

    el('#edit-form').addEventListener('submit', function (e) {
      e.preventDefault();
      var f = e.target;
      var data = {};
      new FormData(f).forEach(function (v, k) { data[k] = String(v).trim(); });
      data.featured = f.elements.featured.checked;
      var id = f.dataset.id;
      if (id) {
        var it = items.filter(function (x) { return String(x.id) === String(id); })[0];
        Object.assign(it, data);
      } else {
        data.id = 'b' + Date.now();
        items.push(data);
      }
      S.save(items).then(function () {
        el('#edit-dialog').close();
        renderListings();
        note('تم الحفظ.');
      }).catch(function (err) { note('تعذر الحفظ: ' + err.message, 'err'); });
    });

    el('#subs-body').addEventListener('click', function (e) {
      var b = e.target.closest('button[data-act]');
      if (!b) return;
      var sid = b.closest('tr').getAttribute('data-sid');
      var act = b.getAttribute('data-act');
      S.setStatus(sid, act === 'approve' ? 'published' : 'rejected').then(function () {
        renderSubs(); note(act === 'approve' ? 'تم القبول.' : 'تم الرفض.');
      });
    });

    /* CSV import */
    el('#csv-file').addEventListener('change', function (e) {
      var file = e.target.files[0];
      if (!file) return;
      var reader = new FileReader();
      reader.onload = function () {
        var rows = CSV.parse(String(reader.result));
        var parsed = CSV.rowsToItems(rows);
        var res = CSV.merge(items.slice(), parsed.items);
        el('#import-preview').hidden = false;
        el('#import-summary').innerHTML =
          '<p>الملف فيه <strong>' + parsed.items.length + '</strong> صف مقروء. ' +
          'هيتضاف <strong>' + res.added + '</strong> جديد، وهيتحدّث <strong>' + res.updated + '</strong> صف موجود (مش هيتكرر).</p>' +
          (parsed.missing.length ? '<p class="warn">أعمدة مش موجودة في الملف: ' + esc(parsed.missing.join(', ')) + '</p>' : '');
        el('#import-apply').dataset.rows = JSON.stringify(res.items);
      };
      reader.readAsText(file, 'UTF-8');
    });

    el('#import-apply').addEventListener('click', function () {
      var next = JSON.parse(el('#import-apply').dataset.rows || '[]');
      S.save(next).then(function () { return S.all(); }).then(function (rows2) {
        items = rows2;
        renderListings();
        el('#import-preview').hidden = true;
        note('تم الاستيراد. الإجمالي الآن ' + items.length + ' نشاط.');
      }).catch(function (err) { note('تعذر الاستيراد: ' + err.message, 'err'); });
    });
  }

  document.addEventListener('DOMContentLoaded', function () {
    bind();
    boot();
  });
})();
