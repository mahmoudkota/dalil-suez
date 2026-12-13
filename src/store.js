/* Data layer. One interface, two adapters:
   - supabase : the live project (public reads, pending submissions, admin writes under RLS)
   - static   : bundled data/businesses.json + browser storage (fallback and offline builds)
   Public pages fall back to the bundled rows if Supabase cannot be reached. */
(function (root) {
  'use strict';
  var cfg = root.SD_CONFIG || {};
  var SB = cfg.supabase || {};
  var MODE = (cfg.mode === 'supabase' && SB.url && SB.anonKey) ? 'supabase' : 'static';
  var BASE = cfg.base || '/';
  var A = root.SDArabic;
  var cache = null;
  var catCache = null;

  function ls(k, d) { try { var v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } }
  function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }

  function decorate(it) {
    var digits = A.digits(it.phone || '');
    var mobile = /^(20)?1[0125]/.test(digits);
    it.wa = it.wa && /^https?:/.test(it.wa) ? it.wa : (mobile ? 'https://wa.me/' + A.waNumber(it.phone, '20') : '');
    it.slug = it.slug || A.slug(it.name, it.id || '');
    return it;
  }

  /* ---------- Supabase REST ---------- */
  var api = {
    url: (SB.url || '').replace(/\/$/, ''),
    key: SB.anonKey || '',
    session: function () {
      var s = ls('sd_session_v1', null);
      if (!s) return null;
      /* drop anything that is not a real Supabase token (e.g. a leftover from the old preview login) */
      if (!s.access_token || String(s.access_token).split('.').length !== 3) {
        try { localStorage.removeItem('sd_session_v1'); } catch (e) {}
        return null;
      }
      if (Date.now() - (s.at || 0) > 12 * 3600 * 1000) return null;
      return s;
    },
    token: function () { var s = this.session(); return (s && s.access_token) || this.key; },
    call: function (path, opts) {
      opts = opts || {};
      var hdrs = { 'apikey': this.key, 'Content-Type': 'application/json' };
      var sess = this.session();
      if (sess && sess.access_token) hdrs['Authorization'] = 'Bearer ' + sess.access_token;
      return fetch(this.url + path, {
        method: opts.method || 'GET',
        headers: Object.assign(hdrs, opts.headers || {}),
        body: opts.body ? JSON.stringify(opts.body) : undefined
      }).then(function (r) {
        return r.text().then(function (t) {
          var d = null;
          try { d = t ? JSON.parse(t) : null; } catch (e) { d = t; }
          if (!r.ok) {
            var msg = (d && (d.message || d.error_description || d.hint || d.msg)) || ('HTTP ' + r.status);
            var err = new Error(msg); err.status = r.status; err.data = d; throw err;
          }
          return d;
        });
      });
    }
  };

  function cats() {
    if (catCache) return Promise.resolve(catCache);
    return api.call('/rest/v1/categories?select=id,slug,name_ar,sort_order&order=sort_order').then(function (rows) {
      catCache = rows || [];
      return catCache;
    });
  }

  function mapRow(r, catList) {
    var c = (catList || []).filter(function (x) { return x.id === r.category_id; })[0] || {};
    const item = decorate({
      id: r.id, import_key: r.import_key, slug: r.slug, name: r.name_ar,
      cat: c.name_ar || '', catSlug: c.slug || '',
      sub: '', area: r.area || '', address: r.address || '',
      phone: r.phone || '', wa: r.whatsapp || '', hours: r.hours || '',
      website: r.website || '', facebook: r.facebook || '', instagram: r.instagram || '',
      tiktok: r.tiktok || '', desc: r.description || '', source: r.source_url || '',
      verified: r.verified_at || '', featured: !!r.is_featured, status: r.status, demo: false
    });
    if ((cfg.hiddenIds || []).indexOf(r.import_key) !== -1) item.hidden = true;
    const bi = (cfg.branchInfo || {})[r.import_key];
    if (bi) {
      if (bi.parent && bi.parent !== r.import_key) { item.hidden = true; item.parentId = bi.parent; }
      if (bi.count) { item.branchCount = bi.count; item.branchAreas = bi.areas || []; }
    }
    return item;
  }

  function toRow(it, catList) {
    var c = (catList || []).filter(function (x) { return x.name_ar === it.cat; })[0] || {};
    return {
      import_key: it.import_key || (it.id && String(it.id).indexOf('-') === -1 ? it.id : 'web-' + A.slug(it.name, String(Date.now()))),
      slug: it.slug || A.slug(it.name, String(Date.now()).slice(-5)),
      name_ar: it.name, category_id: c.id || null,
      area: it.area || null, address: it.address || null, phone: it.phone || null,
      whatsapp: it.wa || null, hours: it.hours || null, website: it.website || null,
      facebook: it.facebook || null, instagram: it.instagram || null, tiktok: it.tiktok || null,
      description: it.desc || null, source_url: it.source || null, verified_at: it.verified || null,
      status: it.status || 'published', is_featured: !!it.featured
    };
  }

  /* ---------- public ---------- */
  var SD = {
    mode: MODE,
    config: cfg,

    all: function () {
      if (cache) return Promise.resolve(cache);
      if (MODE === 'supabase') {
        return Promise.all([cats(), api.call('/rest/v1/businesses?select=*&status=eq.published&order=is_featured.desc,name_ar.asc')])
          .then(function (res) {
            cache = (res[1] || []).map(function (r) { return mapRow(r, res[0]); });
            if (!cache.length) throw new Error('empty');
            return cache;
          })
          .catch(function () { return bundled(); });
      }
      return bundled();
    },

    get: function (slug) {
      return SD.all().then(function (rows) {
        return rows.filter(function (x) { return x.slug === slug; })[0] || null;
      });
    },

    /* owner submission -> a pending row, invisible to the public */
    submit: function (data) {
      if (MODE === 'supabase') {
        return cats().then(function (cl) {
          return api.call('/rest/v1/businesses', {
            method: 'POST',
            headers: { 'Prefer': 'return=minimal' },
            body: [toRow({ name: data.name, cat: data.cat, area: data.area, address: data.address,
              phone: data.phone, wa: data.whatsapp, facebook: data.facebook,
              status: 'pending', featured: false }, cl)]
          });
        }).then(function () { return { ok: true }; });
      }
      var subs = ls('sd_submissions_v1', []);
      subs.unshift(Object.assign({ id: 'sub-' + Date.now(), status: 'pending' }, data));
      lsSet('sd_submissions_v1', subs);
      return Promise.resolve({ ok: true, local: true });
    },

    track: function (kind, id) {
      var type = kind === 'view' ? 'view' : 'contact_click';
      if (MODE === 'supabase' && id) {
        return api.call('/rest/v1/listing_events', {
          method: 'POST', headers: { 'Prefer': 'return=minimal' },
          body: { business_id: id, event_type: type, path: location.pathname, referrer: document.referrer || null }
        }).catch(function () {});
      }
      var ev = ls('sd_events_v1', []);
      ev.push({ k: type, id: id || null, t: Date.now() });
      lsSet('sd_events_v1', ev.slice(-5000));
      return Promise.resolve(true);
    },

    /* ---------- admin ---------- */
    adminAll: function () {
      if (MODE === 'supabase') {
        return Promise.all([cats(), api.call('/rest/v1/businesses?select=*&order=created_at.desc')])
          .then(function (res) { return (res[1] || []).map(function (r) { return mapRow(r, res[0]); }); });
      }
      return SD.all();
    },

    save: function (items) {
      if (MODE === 'supabase') {
        return cats().then(function (cl) {
          return api.call('/rest/v1/businesses?on_conflict=import_key', {
            method: 'POST',
            headers: { 'Prefer': 'resolution=merge-duplicates,return=minimal' },
            body: items.map(function (it) { return toRow(it, cl); })
          });
        }).then(function () { cache = null; return items.length; });
      }
      cache = items.map(decorate);
      lsSet('sd_items_v1', cache);
      return Promise.resolve(cache.length);
    },

    setStatus: function (id, status) {
      if (MODE === 'supabase') {
        return api.call('/rest/v1/businesses?id=eq.' + encodeURIComponent(id), {
          method: 'PATCH', headers: { 'Prefer': 'return=minimal' }, body: { status: status }
        }).then(function () { cache = null; });
      }
      var subs = ls('sd_submissions_v1', []);
      subs.forEach(function (s) { if (s.id === id) s.status = status; });
      lsSet('sd_submissions_v1', subs);
      return Promise.resolve(true);
    },

    remove: function (id) {
      if (MODE === 'supabase') {
        return api.call('/rest/v1/businesses?id=eq.' + encodeURIComponent(id), { method: 'DELETE' })
          .then(function () { cache = null; });
      }
      return SD.all().then(function (items) {
        return SD.save(items.filter(function (it) { return String(it.id) !== String(id); }));
      });
    },

    pending: function () {
      if (MODE === 'supabase') {
        return Promise.all([cats(), api.call('/rest/v1/businesses?select=*&status=eq.pending&order=created_at.desc')])
          .then(function (res) { return (res[1] || []).map(function (r) { return mapRow(r, res[0]); }); });
      }
      return Promise.resolve(ls('sd_submissions_v1', []));
    },

    stats: function () {
      if (MODE === 'supabase') {
        return api.call('/rest/v1/listing_events?select=event_type,business_id&limit=20000').then(function (rows) {
          return aggregate((rows || []).map(function (r) {
            return { kind: r.event_type === 'view' ? 'view' : 'contact', business_id: r.business_id };
          }));
        });
      }
      return Promise.resolve(aggregate(ls('sd_events_v1', []).map(function (e) {
        return { kind: e.k, business_id: e.id };
      })));
    },

    auth: {
      signIn: function (email, password) {
        if (MODE !== 'supabase') {
          return Promise.reject(new Error('قاعدة البيانات غير موصولة في هذه النسخة'));
        }
        return fetch(api.url + '/auth/v1/token?grant_type=password', {
          method: 'POST',
          headers: { 'apikey': api.key, 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: email, password: password })
        }).then(function (r) {
          return r.json().then(function (d) {
            if (!r.ok) {
              var e = new Error('الإيميل أو كلمة المرور غلط. لو الحساب لسه ما اتعملوش تفعيل، اضغط "نسيت كلمة المرور" تحت.');
              e.status = r.status;
              throw e;
            }
            var s = { access_token: d.access_token, refresh_token: d.refresh_token, email: (d.user && d.user.email) || email, at: Date.now() };
            lsSet('sd_session_v1', s);
            return s;
          });
        });
      },
      recover: function (email) {
        if (MODE !== 'supabase') return Promise.reject(new Error('قاعدة البيانات غير موصولة'));
        return fetch(api.url + '/auth/v1/recover', {
          method: 'POST',
          headers: { 'apikey': api.key, 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: email })
        }).then(function (r) {
          if (!r.ok) throw new Error('تعذر إرسال الإيميل، جرّب تاني.');
          return { sent: true };
        });
      },
      /* Reads a recovery or invite link: #access_token=...&refresh_token=...&type=recovery,
         or ?token_hash=...&type=recovery from the newer email templates. */
      fromUrl: function () {
        if (MODE !== 'supabase') return Promise.resolve(null);
        var hash = (location.hash || '').replace(/^#/, '');
        var query = location.search.replace(/^\?/, '');
        var params = new URLSearchParams(hash || query);
        var err = params.get('error_description') || params.get('error');
        if (err) { clean(); return Promise.resolve({ error: err }); }
        var at = params.get('access_token');
        var rt = params.get('refresh_token');
        var th = params.get('token_hash');
        if (!at && !th && params.get('code')) { clean(); return Promise.resolve({ error: 'pkce' }); }
        var type = params.get('type') || '';
        if (at) {
          var s = { access_token: at, refresh_token: rt || '', email: '', at: Date.now() };
          lsSet('sd_session_v1', s);
          clean();
          /* a link is only trusted once Supabase accepts the token */
          return fetch(api.url + '/auth/v1/user', { headers: { 'apikey': api.key, 'Authorization': 'Bearer ' + at } })
            .then(function (r) {
              if (!r.ok) { try { localStorage.removeItem('sd_session_v1'); } catch (e) {} return { error: 'invalid_link' }; }
              return r.json().then(function (u) {
                s.email = (u && u.email) || ''; lsSet('sd_session_v1', s);
                return { session: s, type: type };
              });
            })
            .catch(function () { return { error: 'invalid_link' }; });
        }
        if (th) {
          return fetch(api.url + '/auth/v1/verify', {
            method: 'POST',
            headers: { 'apikey': api.key, 'Content-Type': 'application/json' },
            body: JSON.stringify({ token_hash: th, type: type || 'recovery' })
          }).then(function (r) { return r.json().then(function (d) {
            if (!r.ok) throw new Error(d.msg || d.error_description || 'الرابط غير صالح أو انتهت صلاحيته');
            var s = { access_token: d.access_token, refresh_token: d.refresh_token || '', email: (d.user && d.user.email) || '', at: Date.now() };
            lsSet('sd_session_v1', s); clean();
            return { session: s, type: type };
          }); });
        }
        return Promise.resolve(null);
        function clean() {
          try { history.replaceState(null, '', location.pathname); } catch (e) {}
        }
      },

      me: function () {
        var s = this.session();
        if (!s) return Promise.resolve(null);
        return fetch(api.url + '/auth/v1/user', { headers: { 'apikey': api.key, 'Authorization': 'Bearer ' + s.access_token } })
          .then(function (r) { return r.ok ? r.json() : null; })
          .then(function (u) { if (u && u.email) { s.email = u.email; lsSet('sd_session_v1', s); } return u; })
          .catch(function () { return null; });
      },

      setPassword: function (pw) {
        var s = this.session();
        if (!s) return Promise.reject(new Error('الرابط غير صالح، اطلب رابط جديد.'));
        return fetch(api.url + '/auth/v1/user', {
          method: 'PUT',
          headers: { 'apikey': api.key, 'Authorization': 'Bearer ' + s.access_token, 'Content-Type': 'application/json' },
          body: JSON.stringify({ password: pw })
        }).then(function (r) { return r.json().then(function (d) {
          if (!r.ok) throw new Error(d.msg || d.message || 'تعذر حفظ كلمة المرور');
          s.at = Date.now(); lsSet('sd_session_v1', s);
          return d;
        }); });
      },

      signOut: function () { try { localStorage.removeItem('sd_session_v1'); } catch (e) {} },
      session: function () { return api.session(); }
    }
  };

  function bundled() {
    var saved = ls('sd_items_v1', null);
    if (saved && saved.length) { cache = saved.map(decorate); return Promise.resolve(cache); }
    return fetch(BASE + 'data/businesses.json', { cache: 'no-store' })
      .then(function (r) { return r.json(); })
      .then(function (rows) { cache = rows.map(decorate); return cache; })
      .catch(function () { cache = []; return cache; });
  }

  function aggregate(rows) {
    var by = {}, views = 0, contacts = 0;
    (rows || []).forEach(function (r) {
      if (r.kind === 'view') views++; else contacts++;
      var id = r.business_id || '';
      if (!id) return;
      by[id] = by[id] || { id: id, views: 0, contacts: 0 };
      if (r.kind === 'view') by[id].views++; else by[id].contacts++;
    });
    return { total: { views: views, contacts: contacts, calls: 0 }, by: by };
  }

  root.SDStore = SD;
})(typeof self !== 'undefined' ? self : this);
