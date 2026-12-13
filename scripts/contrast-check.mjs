/* Checks every text-on-colour pair the site uses, for each theme in src/styles.css.
   Run: node scripts/contrast-check.mjs      Exit code 1 if any pair fails WCAG AA. */
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.dirname(path.dirname(new URL(import.meta.url).pathname));
const css = fs.readFileSync(path.join(ROOT, 'src/styles.css'), 'utf8');

function tokens(block) {
  const out = {};
  for (const m of block.matchAll(/--([a-z0-9-]+):\s*(#[0-9a-fA-F]{6})/g)) out[m[1]] = m[2].toLowerCase();
  return out;
}
function blockFor(selector) {
  const i = css.indexOf(selector);
  if (i === -1) throw new Error('missing block ' + selector);
  const j = css.indexOf('}', i);
  return tokens(css.slice(i, j));
}
const lum = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ratio = (a, b) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};

const themes = { suez: blockFor(':root {'), green: blockFor('[data-theme="green"] {') };
let failures = 0;

for (const [name, t] of Object.entries(themes)) {
  const pairs = [
    ['body text on page', t.ink, t.sand, 4.5],
    ['card text on card', t.ink, t.card, 4.5],
    ['secondary text on card', t['ink-2'], t.card, 4.5],
    ['muted text on card', t.muted, t.card, 4.5],
    ['muted text on page', t.muted, t.sand, 4.5],
    ['header: wordmark on header', '#ffffff', t['top-bg'], 4.5],
    ['hero: heading on gradient start', '#ffffff', t.teal, 4.5],
    ['hero: heading on gradient end', '#ffffff', t['teal-2'], 4.5],
    ['hero: sub line on gradient start', '#d2e2ea', t.teal, 4.5],
    ['button (primary) label', '#ffffff', t.teal, 4.5],
    ['button (WhatsApp) label', '#ffffff', t.wa, 4.5],
    ['button (danger) label', '#ffffff', t.danger, 4.5],
    ['link on card', t.teal, t.card, 4.5],
    ['link on page', t.teal, t.sand, 4.5],
    ['gold text on card', t.gold, t.card, 4.5],
    ['bottom nav: active label', t.teal, t.card, 4.5],
    ['bottom nav: idle label', t.muted, t.card, 4.5],
    ['hero search button label on gold', t['on-gold'], t.gold, 4.5],
    ['brand pin on gold badge (icon)', t['on-gold'], t.gold, 3.0],
  ];
  console.log('\n' + name.toUpperCase());
  for (const [label, fg, bg, need] of pairs) {
    if (!fg || !bg) { console.log(`  ?? ${label}: missing token`); failures++; continue; }
    const r = ratio(fg, bg);
    const ok = r >= need;
    if (!ok) failures++;
    console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${label.padEnd(36)} ${r.toFixed(2)} (needs ${need})`);
  }
}
console.log(failures ? `\n${failures} pair(s) below AA` : '\nall pairs pass AA');
process.exit(failures ? 1 : 0);
