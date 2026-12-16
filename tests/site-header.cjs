// Gemeinsame Kopfzeile: Jede Seite trägt genau die Vorlage tools/site-header.html (Navigation, Suche, DE/EN, Konto)
// und lädt die Dateien, die sie braucht. Abweichung beheben: node tools/site-header.cjs
const assert = require('node:assert/strict');
const { run, headerFor } = require('../tools/site-header.cjs');

const problems = run(true);
assert.deepEqual(problems, [], 'Kopfzeile weicht ab:\n' + problems.join('\n'));
// Preise gehören zu Xyntal selbst: letzter Eintrag im Aufklapp-Menü „Produkte“, kein eigener Hauptlink
assert.match(headerFor('preise.html'), /<a class="nav-dd__item" href="\/preise" aria-current="page"><span class="nav-dd__t">Preise<\/span>/);
assert.ok(!headerFor('404.html').includes('class="nav-main" href="/preise"'), 'Preise stehen im Menü „Produkte“, nicht als eigener Hauptlink');
assert.match(headerFor('404.html'), /<summary>Produkte<\/summary>[\s\S]*?href="\/abzeichen"[^\n]*\n\s*<a class="nav-dd__item" href="\/preise">[^\n]*\n\s*<\/div>/, 'Preise ist der letzte Eintrag unter „Produkte“');
assert.match(headerFor('abzeichen.html'), /<a class="nav-dd__item" href="\/abzeichen" aria-current="page">/);
// Dachmarke (docs/PLAN-DACHMARKE.md im App-Repo): Aufklapp-Menüs „Produkte“ und „Für Firmen“
assert.match(headerFor('404.html'), /<summary>Produkte<\/summary>/);
assert.match(headerFor('404.html'), /<summary>Für Firmen<\/summary>/);
for (const item of ['/sites', '/automate', '/build']) assert.ok(headerFor('404.html').includes(`href="${item}"`), 'Für Firmen fehlt: ' + item);
assert.match(headerFor('sites.html'), /<a class="nav-dd__item" href="\/sites" aria-current="page">/);
assert.match(headerFor('index.html'), /<a class="nav-dd__item" href="\/" aria-current="page">/);
assert.ok(!headerFor('404.html').includes('href="/ueber-uns"'), 'Über uns gehört in den Footer, nicht in die Kopfzeile');
assert.match(headerFor('admin.html', 'href="/login?next=admin" data-account'), /href="\/login\?next=admin" data-account/);
assert.ok(!headerFor('404.html').includes('href="/unternehmen"'), 'Die Team-Tarife (/unternehmen) gehören in den Footer und auf die Preise-Seite, nicht in die Kopfzeile');
for (const item of ['/preise', '/xchange', '/mitglieder', '/vorlagen', '/blog', '/abzeichen', '/login#registrieren']) {
  assert.ok(headerFor('404.html').includes(`href="${item}"`), 'Menüpunkt fehlt: ' + item);
}
for (const item of ['/demo', '/matching']) {
  assert.ok(!headerFor('404.html').includes(`href="${item}"`), item + ' gehört in Startseite und Footer, nicht in die Kopfzeile');
}
assert.match(headerFor('404.html'), /<button class="theme-switch" type="button" data-theme-toggle aria-pressed="false" aria-label="Helles Design"/, 'Hell/Dunkel-Umschalter fehlt in der Kopfzeile');
assert.match(headerFor('blog.html'), /<a class="nav-main nav-end" href="\/blog" aria-current="page">Blog<\/a>/);
console.log('PASS: Kopfzeile auf allen Seiten gleich');
