#!/usr/bin/env node
/* Helles Design (data-theme="light") für die ganze Website.
   Ersetzt feste Farben in den Stylesheets durch Variablen mit dem alten Wert als Rückfall:
     color: #ECEAE4   →  color: var(--fg-eceae4, #ECEAE4)
   Im Dunkeln (und auf Seiten ohne flow.css) gilt weiter genau der alte Wert. Nur unter
   html[data-theme="light"] bekommen die Variablen helle Werte; die stehen generiert am Ende von flow.css.
   Läuft beliebig oft (bereits ersetzte Werte stehen in var() und werden übersprungen).
     node tools/theme-light.cjs           Stylesheets umschreiben + Block in flow.css erneuern
     node tools/theme-light.cjs --check   nur prüfen, ob alles umgeschrieben ist (Exit 1 sonst) */
'use strict';
const fs = require('fs');
const path = require('path');

const PUB = path.join(__dirname, '..', 'public');
const CHECK = process.argv.includes('--check');
const RESET = process.argv.includes('--reset');
let ACCENT_VAR = true;

// Eigenes Aussehen, bleibt dunkel: Karten und Profil (gestalten Mitglieder selbst), Baukasten, Admin, interne
// Musterseiten, Weihnachts-Deko, App-Demo (zeigt die dunkle App wie ein Bildschirmfoto).
const SKIP = /^(admin.*|card-.*|xcard|banners|page-canvas|page-editor|profile-kit|profile-builder|linkpage|cosmetics.*|home-app|demo-app|xmas|winter|design-overlay)\.css$/;
const BEGIN = '/* ==== helles Design: generiert von tools/theme-light.cjs, nicht von Hand ändern ==== */';
const END = '/* ==== Ende helles Design (generiert) ==== */';

// ---------- Farben ----------
const NAMED = { white: '#ffffff', black: '#000000' };
function parseHex(h) {
  h = h.slice(1);
  if (h.length === 3 || h.length === 4) h = h.split('').map((c) => c + c).join('');
  const n = parseInt(h.slice(0, 6), 16);
  return { r: n >> 16 & 255, g: n >> 8 & 255, b: n & 255, a: h.length === 8 ? parseInt(h.slice(6), 16) / 255 : 1 };
}
const lin = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
const lum = ({ r, g, b }) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
const contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
const chroma = ({ r, g, b }) => Math.max(r, g, b) - Math.min(r, g, b);
const hex = ({ r, g, b }) => '#' + [r, g, b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('').toUpperCase();
const key = (c) => [c.r, c.g, c.b].map((v) => v.toString(16).padStart(2, '0')).join('');
const PAPER = parseHex('#F7F5F0');
const tinted = (c) => chroma(c) > 30 && !(lum(c) < 0.06 && chroma(c) < 70);
const isAccent = (c) => chroma(c) > 25 && Math.abs(c.r - 140) < 60 && c.g > 150 && c.b > 140 && c.g > c.r + 25; // Türkis-Familie

// Hell-Werte je Rolle. Neutrale Grautöne werden nach Helligkeit (Rot-Kanal genügt bei Grau) eingeordnet.
const LIGHT = {
  bg(c) { // Flächen; eingeordnet nach Helligkeit (gilt auch für das Winterblau)
    if (tinted(c) || lum(c) >= 0.3) return c;           // farbige und helle Flächen bleiben
    const L = lum(c);
    if (L <= 0.0050) return parseHex('#EEEBE4');        // tiefer als der Grund (Mulden, Fußzeile)
    if (L <= 0.0075) return PAPER;                      // Seitengrund
    if (L <= 0.0130) return parseHex('#FFFFFF');        // Karten, Panels
    if (L <= 0.0220) return parseHex('#F2EFE9');        // Hover, zweite Ebene
    if (L <= 0.0450) return parseHex('#E7E3DB');
    if (L <= 0.1200) return parseHex('#D9D5CB');
    if (L >= 0.5) return parseHex('#141413');           // helle Fläche (umgekehrter Knopf) → dunkel
    return parseHex('#3D3C38');
  },
  bd(c) { // Rahmen, Linien
    if (tinted(c)) return isAccent(c) ? parseHex('#2E8277') : darkenTo(c, 3);
    const L = lum(c);
    if (L <= 0.030) return parseHex('#E3DFD6');
    if (L <= 0.070) return parseHex('#D3CEC4');
    if (L <= 0.220) return parseHex('#BDB7AB');
    if (L >= 0.5) return parseHex('#3D3C38');
    return parseHex('#8C8A82');
  },
  fg(c) { // Schrift, Icons
    if (tinted(c)) return isAccent(c) ? parseHex('#1A5E55') : darkenTo(c, 5.8);   // Reserve für getönte Flächen
    const L = lum(c);
    if (L >= 0.72) return parseHex('#141413');
    if (L >= 0.55) return parseHex('#3D3C38');
    if (L >= 0.30) return parseHex('#55544F');
    if (L >= 0.10) return parseHex('#64635D');
    return parseHex('#F7F5F0'); // dunkle Schrift (auf heller Fläche, die im Hellen dunkel wird)
  },
  rgbFg(c) { return lum(c) > 0.3 ? { r: 20, g: 20, b: 19 } : (c.r <= 0x30 ? { r: 247, g: 245, b: 240 } : c); }, // Tönung
  rgbBg(c) { return LIGHT.bg(c); },
};
function darkenTo(c, target) { // gleiche Farbe, so weit abgedunkelt, dass sie auf Papier lesbar ist
  let k = 1, d = { ...c };
  while (contrast(d, PAPER) < target && k > 0.05) { k -= 0.04; d = { r: c.r * k, g: c.g * k, b: c.b * k }; }
  return { r: Math.round(d.r), g: Math.round(d.g), b: Math.round(d.b) };
}

const vars = new Map(); // Name → heller Wert
function token(role, c) {
  const name = `--${role}-${key(c)}`;
  if (!vars.has(name)) {
    const l = role === 'rgb-fg' ? LIGHT.rgbFg(c) : role === 'rgb-bg' ? LIGHT.rgbBg(c) : LIGHT[role](c);
    vars.set(name, role.startsWith('rgb') ? `${l.r}, ${l.g}, ${l.b}` : hex(l));
  }
  return name;
}

// ---------- Rolle aus Eigenschaft bzw. Variablen-Namen ----------
const FG = /^(color|fill|stroke|caret-color|outline(-color)?|text-decoration(-color)?|-webkit-text-fill-color|-webkit-text-stroke(-color)?|column-rule(-color)?|accent-color|scrollbar-color)$/;
const BD = /^(border(-(top|right|bottom|left|block|inline)(-(start|end))?)?(-color)?|border-image|outline)$/;
const BG = /^(background(-color|-image)?|mask)$/;
const SH = /^(box-shadow|text-shadow|filter|-webkit-filter|drop-shadow)$/;
function varRole(name, c, lightBlock, body = '') {
  // Schrift auf Füllfarbe (Türkis, Abzeichen-Blau) bleibt; helles --ink ohne Füllung ist normale Schrift
  if (/^--(ink|on-|ice-on|ice-ink)/.test(name) && (lum(c) < 0.05 || /--[\w-]*fill\s*:/.test(body))) return null; // Schrift auf Türkis: bleibt dunkel
  if (/(fill|grad-btn)/.test(name) && isAccent(c)) return null;              // Türkis-Fläche bleibt
  if (/(line|border|rule|edge|hair|stroke)/.test(name)) return 'bd';
  if (/(^--(bg|g-|s[0-9]|panel|surface|paper|card|base|surf)|-bg)/.test(name)) return 'bg';
  if (/(^--|-)(base|well|key|card|panel|surface|surf|sheet|tile|chip|field|plate|box|pane|win|back|bg)(-|\d|$)/.test(name)) return 'bg';
  if (/(text|ink|^--t-|^--t[0-9]|fg|link|^--nh-[0-9]|^--sf-)/.test(name)) return 'fg';
  if (isAccent(c)) return 'fg';
  if (lum(c) > 0.2) return 'fg';
  return lightBlock || tinted(c) ? null : 'bg';   // dunkler Wert ohne Namen: Fläche, außer die Regel hat selbst eine helle Fläche
}

const COLOR = /(var\([^()]*(?:\([^()]*\)[^()]*)*\)|url\([^)]*\))|#[0-9a-fA-F]{3,8}\b|rgba?\(\s*\d+\s*,\s*\d+\s*,\s*\d+\s*(?:,\s*[\d.]+\s*)?\)|\b(white|black)\b/g;
function parseColor(s) {
  if (s[0] === '#') return parseHex(s);
  if (NAMED[s]) return parseHex(NAMED[s]);
  const m = s.match(/[\d.]+/g).map(Number);
  return { r: m[0], g: m[1], b: m[2], a: m.length > 3 ? m[3] : 1 };
}

// Ein Wert einer Deklaration; ctx: { role, blockColored, isVar, name }
function convertValue(prop, value, ctx) {
  return value.replace(COLOR, (m, v) => {
    if (v) return m; // steht schon in var()
    if (/^#[0-9a-fA-F]+$/.test(m) && ![4, 5, 7, 9].includes(m.length)) return m;
    const c = parseColor(m);
    const alpha = c.a < 1;
    let role = ctx.role;
    if (role === 'sh') { // Schatten: Schwarz bleibt, wird im Hellen weicher; helle Lichtkanten bleiben
      if (alpha && lum(c) < 0.02) return `rgba(${c.r}, ${c.g}, ${c.b}, calc(${c.a} * var(--sh-k, 1)))`;
      return m;
    }
    if (!role) return m;
    if (role === 'fg' && ctx.blockColored && !ctx.isVar && !ctx.textBg) return m; // Schrift auf farbiger Fläche bleibt
    if (alpha) {
      const light = lum(c) > 0.3;
      if (!light && c.r === 0 && c.g === 0 && c.b === 0) return m;   // Abdunkeln (Overlays, Kanten) bleibt
      const t = token(light || role !== 'bg' ? 'rgb-fg' : 'rgb-bg', c);
      return `rgba(var(${t}, ${c.r}, ${c.g}, ${c.b}), ${c.a})`;
    }
    if (role === 'bg' && (tinted(c) || lum(c) >= 0.3)) return m; // farbige und helle Flächen (Sand, Creme, Weiß) bleiben
    // Dunkle Schrift steht fast immer auf Türkis oder einer hellen Fläche: bleibt dunkel, außer die helle Fläche
    // derselben Regel wird im Hellen dunkel (dann dreht die Schrift mit)
    if (role === 'fg' && lum(c) < 0.10 && !tinted(c) && !ctx.textBg) return m;
    return `var(${token(role, c)}, ${m})`;
  });
}

function roleOf(prop) {
  if (FG.test(prop)) return 'fg';
  if (BD.test(prop)) return 'bd';
  if (BG.test(prop)) return 'bg';
  if (SH.test(prop)) return 'sh';
  return null;
}
const ACCENT_BG = /background[^:]*:\s*[^;]*(#8CCFC6|#A6DDD5|#5FB3A9|var\(--(ac|accent|ice|key|grad|cy|bl|v|p)\b[^)]*\))/i;
function blockColored(body) {
  if (ACCENT_BG.test(body)) return true;
  const m = body.match(/background(?:-color)?\s*:\s*([^;]+)/g) || [];
  return m.some((d) => (d.match(/#[0-9a-fA-F]{6}\b|rgb\(\s*\d+\s*,\s*\d+\s*,\s*\d+\s*\)/g) || []).some((x) => tinted(parseColor(x))));
}

function convertCss(src) {
  let changed = 0;
  // Innerste Blöcke = Regeln (Kommentare vorher ausblenden, damit sie nicht umgeschrieben werden)
  const comments = [];
  let s = src.replace(/\/\*[\s\S]*?\*\//g, (c) => `\u0000${comments.push(c) - 1}\u0000`);
  s = s.replace(/([^{}]*)\{([^{}]*)\}/g, (all, sel, body) => {
    if (/data-theme|theme-anim/.test(sel)) return all; // eigene Hell-/Dunkel-Regeln nicht anfassen
    const colored = blockColored(body);
    const lightBg = (body.match(/background(?:-color)?\s*:\s*([^;]+)/g) || []).some((d) => (d.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b|\bwhite\b/g) || []).some((x) => { const c = parseColor(x); return chroma(c) <= 30 && c.r >= 0xC0; }));
    // Umgekehrte Knöpfe: Fläche in Schriftfarbe (var(--text) …) wird im Hellen dunkel, ihre dunkle Schrift muss mitdrehen
    const textBg = /background(?:-color)?\s*:[^;]*var\(--(text|t-1|t1|fg|nh-1|sf-1|paper|grad-btn|sf-accent|tf-t1)\b/.test(body) && !/background(?:-color)?\s*:[^;]*var\(--(text|t-1)-(2|3|dim|muted)/.test(body);
    const out = body.replace(/(^|[;\s])(--[\w-]+|[a-z-]+)(\s*:\s*)([^;]+)/g, (d, pre, prop, sep, value) => {
      let nv;
      if (prop.startsWith('--')) {
        // Variablen-Definition: reine Farbe oder RGB-Tupel
        const tuple = value.trim().match(/^(\d+)\s*,\s*(\d+)\s*,\s*(\d+)$/);
        if (tuple) {
          const c = { r: +tuple[1], g: +tuple[2], b: +tuple[3], a: 1 };
          if (/^--(ac|accent)-rgb$/.test(prop)) return d;
          if (lum(c) <= 0.3 && !/(bg|lg-rgb|g-rgb|base|surface|panel|paper)/.test(prop)) return d;
          const t = token(lum(c) > 0.3 ? 'rgb-fg' : 'rgb-bg', c);
          nv = `var(${t}, ${value.trim()})`;
        } else {
          const one = value.trim().match(/^(#[0-9a-fA-F]{3,8}|white|black)$/);
          if (one) {
            const c = parseColor(one[1]);
            const role = varRole(prop, c, lightBg, body);
            if (!role || (role === 'bg' && (tinted(c) || lum(c) >= 0.3) && !isAccent(c)) || (role === 'fg' && lum(c) < 0.10 && !tinted(c))) return d;
            nv = role === 'bg' && isAccent(c) ? value : `var(${token(role, c)}, ${value.trim()})`;
          } else {
            const role = /(shadow)/.test(prop) ? 'sh' : /(line|border|rule|edge|hair)/.test(prop) ? 'bd' : /(bg|surface|panel|chip|soft|track|glow)/.test(prop) ? 'bg' : /(text|ink|fg)/.test(prop) ? 'fg' : null;
            if (!role) return d;
            nv = convertValue(prop, value, { role, blockColored: false, isVar: true, name: prop });
          }
        }
      } else {
        const role = roleOf(prop);
        if (!role) return d;
        if (role === 'bg' && ACCENT_VAR && /^\s*var\(--(bl|ac|cy|accent|ice|key|cyan|soft)\)\s*(!important)?\s*$/.test(value)) {
          const nv2 = value.replace(/var\(--([\w-]+)\)/, 'var(--fill-ac, var(--$1))');
          changed++; return pre + prop + sep + nv2;
        }
        nv = convertValue(prop, value, { role, blockColored: colored, isVar: false, lightBg, textBg });
      }
      if (nv !== value) changed++;
      return pre + prop + sep + nv;
    });
    return sel + '{' + out + '}';
  });
  s = s.replace(/\u0000(\d+)\u0000/g, (m, i) => comments[+i]);
  return { css: s, changed };
}

function unconvert(t) { // zurück auf die festen Werte (damit geänderte Regeln neu greifen)
  return t
    .replace(/var\(--fill-ac, (var\(--[\w-]+\))\)/g, '$1')
    .replace(/var\(--(?:fg|bd|bg)-[0-9a-f]{6}, ([^()]+?)\)/g, '$1')
    .replace(/rgba\(var\(--rgb-(?:fg|bg)-[0-9a-f]{6}, (\d+), (\d+), (\d+)\), ([\d.]+)\)/g, 'rgba($1, $2, $3, $4)')
    .replace(/var\(--rgb-(?:fg|bg)-[0-9a-f]{6}, (\d+, \d+, \d+)\)/g, '$1')
    .replace(/rgba\((\d+), (\d+), (\d+), calc\(([\d.]+) \* var\(--sh-k, 1\)\)\)/g, 'rgba($1, $2, $3, $4)');
}
// ---------- Lauf ----------
const files = [...fs.readdirSync(PUB).filter((f) => f.endsWith('.css')).map((f) => f), ...fs.readdirSync(path.join(PUB, 'css')).filter((f) => f.endsWith('.css')).map((f) => 'css/' + f)];
let todo = 0;
for (const f of files) {
  if (SKIP.test(path.basename(f))) continue;
  const p = path.join(PUB, f);
  let src = fs.readFileSync(p, 'utf8').replace(/\r\n/g, '\n');
  src = unconvert(src);
  ACCENT_VAR = f !== 'css/abzeichen.css';
  if (f === 'flow.css') { const i = src.indexOf(BEGIN); if (i >= 0) src = src.slice(0, i).trimEnd() + '\n'; }
  const { css, changed } = convertCss(src);
  const orig = fs.readFileSync(p, 'utf8').replace(/\r\n/g, '\n');
  const next = f === 'flow.css' ? css.trimEnd() + '\n\n' + orig.slice(orig.indexOf(BEGIN) >= 0 ? orig.indexOf(BEGIN) : orig.length) : css;
  if (next !== orig) { todo += changed; if (!CHECK) fs.writeFileSync(p, next); console.log(`${f}: ${changed}`); }
}
// <style> in den Seiten (ohne Seiten mit festem Aussehen)
const LOCKED_HTML = /^(admin.*|u|meine-karte|cosmetics.*|xp-widget|index-neu|beta|demo|google.*)\.html$/;
for (const f of fs.readdirSync(PUB).filter((x) => x.endsWith('.html') && !LOCKED_HTML.test(x))) {
  const p = path.join(PUB, f), orig = fs.readFileSync(p, 'utf8').replace(/\r\n/g, '\n');
  if (!orig.includes('<style')) continue;
  ACCENT_VAR = true;
  const next = orig.replace(/(<style[^>]*>)([\s\S]*?)(<\/style>)/g, (m, a, body, b) => a + convertCss(unconvert(body)).css + b);
  if (next !== orig) { todo++; if (!CHECK) fs.writeFileSync(p, next); console.log(`${f}: <style>`); }
}
// Werte, die schon in var() stehen, für den generierten Block einsammeln
for (const f of files) {
  if (SKIP.test(path.basename(f))) continue;
  const txt = fs.readFileSync(path.join(PUB, f), 'utf8');
  for (const m of txt.matchAll(/var\(--(fg|bd|bg|rgb-fg|rgb-bg)-([0-9a-f]{6}),/g)) token(m[1], parseHex('#' + m[2]));
}
for (const f of fs.readdirSync(PUB).filter((x) => x.endsWith('.html'))) {
  const txt = fs.readFileSync(path.join(PUB, f), 'utf8');
  for (const m of txt.matchAll(/var\(--(fg|bd|bg|rgb-fg|rgb-bg)-([0-9a-f]{6}),/g)) token(m[1], parseHex('#' + m[2]));
}
if (CHECK) { console.log(todo ? `${todo} feste Farben übrig` : 'Alle Farben umgestellt.'); process.exit(todo ? 1 : 0); }

const names = [...vars.keys()].sort();
const block = [
  BEGIN,
  'html[data-theme="light"] {',
  ...names.map((n) => `  ${n}: ${vars.get(n)};`),
  '}',
  '/* Inseln, die im hellen Design dunkel bleiben (data-theme="dark" an einem Element, z. B. App-Demo): Rückfallwerte gelten */',
  'html[data-theme="light"] [data-theme="dark"] {',
  '  ' + names.map((n) => `${n}: initial;`).join(' '),
  '}',
  END,
  '',
].join('\n');
const flow = path.join(PUB, 'flow.css');
let ftxt = fs.readFileSync(flow, 'utf8');
const i = ftxt.indexOf(BEGIN);
if (i >= 0) ftxt = ftxt.slice(0, i).trimEnd() + '\n';
fs.writeFileSync(flow, ftxt.trimEnd() + '\n\n' + block);
console.log(`Variablen: ${names.length}`);
