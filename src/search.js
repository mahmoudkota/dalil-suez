/* Search + filter over the directory rows. Pure functions so they can be tested in node. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./arabic.js'));
  else root.SDSearch = factory(root.SDArabic);
})(typeof self !== 'undefined' ? self : this, function (A) {
  function haystack(item) {
    if (!item.__hay) {
      var parts = [item.name, item.cat, item.sub, item.area, item.address, item.desc, item.offer];
      if (item.aliases) parts = parts.concat(item.aliases);
      if (item.catAliases) parts = parts.concat(item.catAliases);
      item.__hay = A.normalize(parts.filter(Boolean).join(' '));
    }
    return item.__hay;
  }

  /* which categories the query itself points at (name or alias), so the UI can surface the category */
  function matchCategories(cats, q) {
    var nq = A.normalize(q);
    if (!nq) return [];
    return (cats || []).filter(function (c) {
      var names = [c.name].concat(c.aliases || []);
      return names.some(function (n) {
        var nn = A.normalize(n);
        return nn && (nn.indexOf(nq) !== -1 || nq.indexOf(nn) !== -1);
      });
    });
  }

  function matchesQuery(item, q) {
    var nq = A.normalize(q);
    if (!nq) return true;
    var hay = haystack(item);
    /* every word must appear somewhere: "كافيه الشط" finds it, "كافيه الجناين" does not */
    var words = nq.split(' ').filter(Boolean);
    for (var i = 0; i < words.length; i++) {
      var w = words[i];
      if (hay.indexOf(w) === -1) {
        /* also try the word without the definite article */
        var stripped = w.replace(/^ال/, '');
        if (stripped !== w && hay.indexOf(stripped) !== -1) continue;
        return false;
      }
    }
    return true;
  }

  function filter(items, opts) {
    opts = opts || {};
    var out = items.filter(function (it) {
      if (it.hidden) return false;
      if (opts.cat && it.cat !== opts.cat) return false;
      if (opts.sub && it.sub !== opts.sub) return false;
      if (opts.area && it.area !== opts.area) return false;
      if (opts.featuredOnly && !it.featured) return false;
      if (opts.offersOnly && !it.offer) return false;
      if (opts.q && !matchesQuery(it, opts.q)) return false;
      return true;
    });
    if (opts.sort === 'name') {
      out.sort(function (a, b) { return String(a.name).localeCompare(String(b.name), 'ar'); });
    } else {
      /* default: featured first, then alphabetical */
      out.sort(function (a, b) {
        if (!!b.featured !== !!a.featured) return b.featured ? 1 : -1;
        return String(a.name).localeCompare(String(b.name), 'ar');
      });
    }
    return out;
  }

  function counts(items) {
    var byCat = {}, byArea = {};
    items.forEach(function (it) {
      if (it.hidden) return;
      if (it.cat) byCat[it.cat] = (byCat[it.cat] || 0) + 1;
      if (it.area) byArea[it.area] = (byArea[it.area] || 0) + 1;
    });
    return { byCat: byCat, byArea: byArea };
  }

  return { filter: filter, matchesQuery: matchesQuery, counts: counts, matchCategories: matchCategories };
});
