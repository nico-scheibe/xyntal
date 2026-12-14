// Gemeinsame Kopfzeile: Die Vorlage tools/site-header.html ist die einzige Quelle für den Kopf aller Seiten.
// Dieses Skript schreibt sie in jede Seite unter public/, die <header class="nav"> hat, und markiert dabei den
// eigenen Menüpunkt mit aria-current="page". Ein Login-Link mit ?next=… (z. B. admin.html) bleibt erhalten.
//
//   node tools/site-header.cjs           Seiten auf den Stand der Vorlage bringen
//   node tools/site-header.cjs --check   nur prüfen (Test: tests/site-header.cjs)
//
// Neue Seite: <header class="nav"></header> an die Stelle setzen, Skript laufen lassen. Die Seite muss außerdem
// site-header.css, winter.css (Weihnachtszeit), flow.css + flow.js (Schrift, Ecken, Bewegung, weiches Scrollen), site-search.css, i18n.js, site-search.js und account-menu.js laden (Suche, DE/EN, Konto, Handy-Menü).
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '../public');
const template = fs.readFileSync(path.join(__dirname, 'site-header.html'), 'utf8').trim();
const HEADER_RE = /<header class="nav"[^>]*>[\s\S]*?<\/header>|<header class="nav"><\/header>/;
const NEEDS = ['site-header.css', 'winter.css', 'site-search.css', 'flow.css', 'flow.js', 'i18n.js', 'site-search.js', 'account-menu.js'];
// Weiterleitungen und Seiten ohne sichtbaren Inhalt brauchen keine Kopfzeile
// start-entwurf.html und changelog.html: Entwurf der neuen Startseite mit eigener, schlanker Kopfzeile (bis nico entscheidet)
// Interne Testseiten (cosmetics-*.html) und das eingebettete Widget (xp-widget.html) haben bewusst keine Kopfzeile
const NO_HEADER = new Set(['beta.html', 'mitglied-werden.html', 'meine-seite.html', 'index-neu.html', 'start-entwurf.html', 'changelog.html', 'google9117876a08b467ff.html', 'cosmetics-matrix.html', 'cosmetics-test.html', 'xp-widget.html']);

function headerFor(file, current) {
  const page = file.replace(/\.html$/, '');
  // Hauptlinks und Einträge der Aufklapp-Menüs (Produkte, Für Firmen); die Startseite steht als "/" im Menü
  const href = page === 'index' ? '/' : `/${page}`;
  let out = template.replace(new RegExp(`(<a class="(?:nav-main(?: nav-end)?|nav-dd__item)" href="${href}")>`), '$1 aria-current="page">');
  const next = /href="(\/login\?next=[a-z-]+)" data-account/.exec(current || '');
  if (next) out = out.replace('href="/login" data-account', `href="${next[1]}" data-account`);
  return out;
}

function pages() {
  return fs.readdirSync(root).filter((f) => f.endsWith('.html')).sort();
}

function run(check) {
  const problems = [];
  for (const file of pages()) {
    const full = path.join(root, file);
    const html = fs.readFileSync(full, 'utf8');
    const m = HEADER_RE.exec(html);
    if (!m) {
      if (!NO_HEADER.has(file)) problems.push(`${file}: keine gemeinsame Kopfzeile (<header class="nav">)`);
      continue;
    }
    const want = headerFor(file, m[0]);
    if (m[0] !== want) {
      if (check) problems.push(`${file}: Kopfzeile weicht von tools/site-header.html ab`);
      else fs.writeFileSync(full, html.slice(0, m.index) + want + html.slice(m.index + m[0].length));
    }
    for (const need of NEEDS) {
      if (!new RegExp(`(?:href|src)="/?${need.replace('.', '\\.')}`).test(html)) problems.push(`${file}: lädt ${need} nicht`);
    }
  }
  return problems;
}

if (require.main === module) {
  const check = process.argv.includes('--check');
  const problems = run(check);
  if (problems.length) { console.error(problems.join('\n')); process.exit(1); }
  console.log(check ? 'Kopfzeile: alle Seiten gleich.' : 'Kopfzeile: Seiten aktualisiert.');
}
module.exports = { run, headerFor, NO_HEADER };
