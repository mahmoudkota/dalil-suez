/* Arabic text helpers: normalization for search, Latin slugs for URLs. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.SDArabic = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  var TASHKEEL = /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g;

  function normalize(s) {
    if (s === null || s === undefined) return '';
    return String(s)
      .replace(TASHKEEL, '')
      .replace(/[\u0623\u0625\u0622\u0671]/g, '\u0627')
      .replace(/\u0649/g, '\u064A')
      .replace(/\u0629/g, '\u0647')
      .replace(/\u0624/g, '\u0648')
      .replace(/\u0626/g, '\u064A')
      .replace(/[\u200B-\u200F\u061C]/g, '')
      .replace(/[\u0660-\u0669]/g, function (d) { return String(d.charCodeAt(0) - 0x0660); })
      .replace(/[\u06F0-\u06F9]/g, function (d) { return String(d.charCodeAt(0) - 0x06F0); })
      .toLowerCase()
      .replace(/\s+/g, ' ')
      .trim();
  }

  var MAP = {
    '\u0627': 'a', '\u0628': 'b', '\u062A': 't', '\u062B': 'th', '\u062C': 'g', '\u062D': 'h',
    '\u062E': 'kh', '\u062F': 'd', '\u0630': 'dh', '\u0631': 'r', '\u0632': 'z', '\u0633': 's',
    '\u0634': 'sh', '\u0635': 's', '\u0636': 'd', '\u0637': 't', '\u0638': 'z', '\u0639': 'a',
    '\u063A': 'gh', '\u0641': 'f', '\u0642': 'q', '\u0643': 'k', '\u0644': 'l', '\u0645': 'm',
    '\u0646': 'n', '\u0647': 'h', '\u0648': 'w', '\u064A': 'y'
  };

  function slug(s, suffix) {
    var n = normalize(s);
    var out = '';
    for (var i = 0; i < n.length; i++) {
      var ch = n[i];
      if (MAP[ch] !== undefined) out += MAP[ch];
      else if (/[a-z0-9]/.test(ch)) out += ch;
      else out += '-';
    }
    out = out.replace(/-+/g, '-').replace(/^-|-$/g, '');
    if (!out) out = 'listing';
    if (suffix) out = out + '-' + suffix;
    return out;
  }

  function digits(s) {
    return String(s === null || s === undefined ? '' : s).replace(/[^\d]/g, '');
  }

  /* wa.me wants the full international number without + or leading zero. */
  function waNumber(phone, countryCode) {
    var cc = countryCode || '20';
    var d = digits(phone);
    if (!d) return '';
    if (d.indexOf('00') === 0) d = d.slice(2);
    if (d.indexOf(cc) === 0 && d.length > cc.length + 6) return d;
    if (d.charAt(0) === '0') d = d.slice(1);
    return cc + d;
  }

  return { normalize: normalize, slug: slug, digits: digits, waNumber: waNumber };
});
