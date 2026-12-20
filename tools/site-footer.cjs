// Gemeinsamer Footer: Die Vorlage tools/site-footer.html ist die einzige Quelle für den Footer aller Seiten.
// Dieses Skript schreibt sie in jede Seite unter public/, die <footer class="foot"> hat.
//
//   node tools/site-footer.cjs           Seiten auf den Stand der Vorlage bringen
//   node tools/site-footer.cjs --check   nur prüfen (Test: tests/site-footer.cjs)
//
// Neue Seite: <footer class="foot"></footer> einsetzen, Skript laufen lassen; die Seite lädt css/neu.css oder footer-home.css.
const fs = require('node:fs');
const path = require('node:path');
const { NO_HEADER } = require('./site-header.cjs');

const root = path.resolve(__dirname, '../public');
const template = fs.readFileSync(path.join(__dirname, 'site-footer.html'), 'utf8').trim();
const FOOTER_RE = /<footer class="foot">[\s\S]*?<\/footer>/;
// Interne Seiten ohne Footer (Admin, Anmeldung aus der App, Bestätigung mit eigenem Abschluss)
const NO_FOOTER = new Set([...NO_HEADER, 'admin.html', 'app-anmeldung.html', 'bestaetigt.html']);

function run(check) {
  const problems = [];
  for (const file of fs.readdirSync(root).filter((f) => f.endsWith('.html')).sort()) {
    const full = path.join(root, file);
    const html = fs.readFileSync(full, 'utf8');
    const m = FOOTER_RE.exec(html);
    if (!m) {
      if (!NO_FOOTER.has(file)) problems.push(`${file}: kein gemeinsamer Footer (<footer class="foot">)`);
      continue;
    }
    if (m[0] === template) continue;
    if (check) problems.push(`${file}: Footer weicht von tools/site-footer.html ab`);
    else fs.writeFileSync(full, html.slice(0, m.index) + template + html.slice(m.index + m[0].length));
  }
  return problems;
}

if (require.main === module) {
  const check = process.argv.includes('--check');
  const problems = run(check);
  if (problems.length) { console.error(problems.join('\n')); process.exit(1); }
  console.log(check ? 'Footer: alle Seiten gleich.' : 'Footer: Seiten aktualisiert.');
}
module.exports = { run };
