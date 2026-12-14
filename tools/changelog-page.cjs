// Schreibt public/changelog.html aus server/releases/changelog.json der Desktop-App (Repo xyntal-app-windows).
// Aufruf: node tools/changelog-page.cjs <pfad/zu/changelog.json> [anzahl=12]
// Deutsch und Englisch stehen beide im HTML; CSS zeigt je nach <html lang> eine Fassung (i18n.js setzt lang).
const fs = require('node:fs');
const path = require('node:path');

const src = process.argv[2];
if (!src) { console.error('Pfad zu changelog.json fehlt'); process.exit(1); }
const count = Number(process.argv[3] || 12);
const all = JSON.parse(fs.readFileSync(src, 'utf8')).releases || [];
const desktop = all.filter((r) => !Array.isArray(r.platforms) || r.platforms.some((p) => p === 'windows' || p === 'macos')).slice(0, count);

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const MONTHS_DE = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
const MONTHS_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const dateDe = (d) => { const [y, m, t] = d.split('-').map(Number); return `${t}. ${MONTHS_DE[m - 1]} ${y}`; };
const dateEn = (d) => { const [y, m, t] = d.split('-').map(Number); return `${MONTHS_EN[m - 1]} ${t}, ${y}`; };

function block(r, lang) {
  const de = lang === 'de';
  const t = de ? (r.de || r) : r;
  const groups = [['new', de ? 'Neu' : 'New'], ['improved', de ? 'Besser' : 'Improved'], ['fixed', de ? 'Behoben' : 'Fixed']];
  const lists = groups.filter(([k]) => (t[k] || []).length).map(([k, h]) =>
    `<div class="rel__g"><h3 class="label">${h}</h3><ul>${t[k].map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>`).join('');
  return `<div class="rel__body" lang="${lang}"${de ? '' : ' data-no-i18n'}><p class="rel__sum">${esc(t.summary || '')}</p>${lists}</div>`;
}

const items = desktop.map((r) => `
      <article class="rel" id="v${esc(r.version)}" data-reveal>
        <div class="rel__meta"><h2 class="rel__v">${esc(r.version)}</h2><p class="rel__d"><time datetime="${esc(r.date)}"><span lang="de">${dateDe(r.date)}</span><span lang="en" data-no-i18n>${dateEn(r.date)}</span></time></p></div>
        <div>${block(r, 'de')}${block(r, 'en')}</div>
      </article>`).join('');

const tplPath = path.join(__dirname, 'changelog-page.html');
const out = fs.readFileSync(tplPath, 'utf8').replace('<!--RELEASES-->', items.trim());
fs.writeFileSync(path.join(__dirname, '../public/changelog.html'), out);
console.log(`changelog.html: ${desktop.length} Versionen`);
