/* CSV parse + import. Pure functions so the import can be tested outside the browser. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./arabic.js'));
  else root.SDCSV = factory(root.SDArabic);
})(typeof self !== 'undefined' ? self : this, function (A) {

  /* RFC4180-ish parser: quoted fields, escaped quotes, CRLF, BOM. */
  function parse(text) {
    if (text && text.charCodeAt(0) === 0xFEFF) text = text.slice(1);
    var rows = [], row = [], field = '', inQuotes = false;
    for (var i = 0; i < text.length; i++) {
      var c = text[i];
      if (inQuotes) {
        if (c === '"') {
          if (text[i + 1] === '"') { field += '"'; i++; }
          else inQuotes = false;
        } else field += c;
      } else if (c === '"') {
        inQuotes = true;
      } else if (c === ',') {
        row.push(field); field = '';
      } else if (c === '\n') {
        row.push(field); field = '';
        rows.push(row); row = [];
      } else if (c === '\r') {
        /* skip, handled by \n */
      } else field += c;
    }
    if (field.length || row.length) { row.push(field); rows.push(row); }
    return rows.filter(function (r) { return r.some(function (v) { return String(v).trim() !== ''; }); });
  }

  /* Column headers, exactly as the data collection spec names them. */
  var COLUMNS = [
    { key: 'name', labels: ['اسم النشاط التجاري', 'اسم النشاط', 'الاسم', 'name'] },
    { key: 'cat', labels: ['التصنيف الرئيسي', 'التصنيف', 'القسم', 'category'] },
    { key: 'sub', labels: ['التصنيف الفرعي', 'التخصص', 'subcategory'] },
    { key: 'address', labels: ['العنوان', 'عنوان النشاط', 'address'] },
    { key: 'area', labels: ['المنطقة', 'الحي', 'area'] },
    { key: 'phone', labels: ['رقم التواصل التجاري المعلن', 'رقم التواصل', 'التليفون', 'phone'] },
    { key: 'hours', labels: ['مواعيد العمل', 'المواعيد', 'hours'] },
    { key: 'website', labels: ['الموقع الإلكتروني', 'الموقع', 'website'] },
    { key: 'facebook', labels: ['فيسبوك', 'facebook'] },
    { key: 'instagram', labels: ['انستجرام', 'إنستجرام', 'instagram'] },
    { key: 'tiktok', labels: ['تيك توك', 'tiktok'] },
    { key: 'desc', labels: ['وصف مختصر للخدمات', 'الوصف', 'description'] },
    { key: 'source', labels: ['رابط مصدر المعلومات', 'المصدر', 'source'] },
    { key: 'verified', labels: ['تاريخ التحقق من البيانات', 'تاريخ التحقق', 'verified'] }
  ];

  function headerMap(headerRow) {
    var map = {};
    var norm = headerRow.map(function (h) { return A.normalize(h).replace(/[أإآ]/g, 'ا'); });
    COLUMNS.forEach(function (col) {
      for (var i = 0; i < norm.length; i++) {
        for (var j = 0; j < col.labels.length; j++) {
          if (norm[i] === A.normalize(col.labels[j]).replace(/[أإآ]/g, 'ا')) { map[col.key] = i; return; }
        }
      }
    });
    return map;
  }

  function rowsToItems(rows) {
    if (!rows.length) return { items: [], missing: COLUMNS.map(function (c) { return c.key; }) };
    var map = headerMap(rows[0]);
    var missing = COLUMNS.filter(function (c) { return map[c.key] === undefined; }).map(function (c) { return c.key; });
    var items = [];
    for (var r = 1; r < rows.length; r++) {
      var row = rows[r];
      var it = {};
      COLUMNS.forEach(function (col) {
        var idx = map[col.key];
        it[col.key] = idx === undefined ? '' : String(row[idx] === undefined ? '' : row[idx]).trim();
      });
      if (!it.name) continue;
      items.push(it);
    }
    return { items: items, missing: missing, mapped: map };
  }

  function keyOf(it) {
    return A.normalize(it.name) + '|' + A.normalize(it.area);
  }

  /* Idempotent merge: a row already present (same name + area) is updated, not duplicated. */
  function merge(existing, incoming) {
    var byKey = {};
    var out = existing.slice();
    out.forEach(function (it, i) { byKey[keyOf(it)] = i; });
    var added = 0, updated = 0;
    incoming.forEach(function (it) {
      var k = keyOf(it);
      if (byKey[k] !== undefined) {
        var target = out[byKey[k]];
        var changed = false;
        Object.keys(it).forEach(function (f) {
          if (it[f] !== '' && it[f] !== target[f]) { target[f] = it[f]; changed = true; }
        });
        if (changed) { delete target.__hay; updated++; }
      } else {
        byKey[k] = out.length;
        out.push(it);
        added++;
      }
    });
    return { items: out, added: added, updated: updated };
  }

  return { parse: parse, rowsToItems: rowsToItems, merge: merge, keyOf: keyOf, COLUMNS: COLUMNS };
});
