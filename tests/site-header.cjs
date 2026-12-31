// Gemeinsame Kopfzeile: Jede Seite trägt genau die Vorlage tools/site-header.html (Navigation, Suche, DE/EN, Konto)
// und lädt die Dateien, die sie braucht. Abweichung beheben: node tools/site-header.cjs
const assert = require('node:assert/strict');
const { run, headerFor } = require('../tools/site-header.cjs');

const problems = run(true);
assert.deepEqual(problems, [], 'Kopfzeile weicht ab:\n' + problems.join('\n'));
// Menüleiste (31.12.2026): Aufklapp-Menü „Menü“, vier Hauptlinks, Herz-Knopf zur Unterstützen-Seite
const kopf = headerFor('404.html');
assert.match(kopf, /<summary><span class="nav-dd__breit">Menü<\/span>/);
for (const [href, name] of [['/mitglieder', 'Leute finden'], ['/demo', 'Die App'], ['/community', 'Community'], ['/preise', 'Preise']]) {
  assert.match(kopf, new RegExp(`<a class="nav-main(?: nav-end)?" href="${href}">${name}</a>`), 'Hauptlink fehlt: ' + name);
}
for (const item of ['/matching', '/xchange', '/abzeichen', '/blog', '/vorlagen', '/unternehmen', '/claude-verbinden', '/download']) {
  assert.ok(kopf.includes(`<a class="nav-dd__item" href="${item}">`), 'Eintrag im Menü fehlt: ' + item);
}
assert.match(kopf, /<a class="nav-dd__xyno" href="\/maskottchen">/);
assert.match(kopf, /<a class="nav-herz" href="\/unterstuetzen">/, 'Herz-Knopf fehlt');
assert.ok(kopf.includes('href="/login#registrieren"'));
// Dienstleistungen für Firmen gibt es hier nicht mehr (31.12.2026)
for (const item of ['/dienstleistungen', '/sites', '/automate', '/build', '/studio']) assert.ok(!kopf.includes(`href="${item}"`), 'Dienstleistung noch im Menü: ' + item);
assert.match(headerFor('preise.html'), /<a class="nav-main nav-end" href="\/preise" aria-current="page">Preise<\/a>/);
assert.match(headerFor('abzeichen.html'), /<a class="nav-dd__item" href="\/abzeichen" aria-current="page">/);
assert.match(headerFor('admin.html', 'href="/login?next=admin" data-account'), /href="\/login\?next=admin" data-account/);
assert.match(kopf, /<button class="theme-switch" type="button" data-theme-toggle aria-pressed="false" aria-label="Helles Design"/, 'Hell/Dunkel-Umschalter fehlt in der Kopfzeile');
console.log('PASS: Kopfzeile auf allen Seiten gleich');
