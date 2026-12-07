// Gemeinsame Kopfzeile: Jede Seite trägt genau die Vorlage tools/site-header.html (Navigation, Suche, DE/EN, Konto)
// und lädt die Dateien, die sie braucht. Abweichung beheben: node tools/site-header.cjs
const assert = require('node:assert/strict');
const { run, headerFor } = require('../tools/site-header.cjs');

const problems = run(true);
assert.deepEqual(problems, [], 'Kopfzeile weicht ab:\n' + problems.join('\n'));
assert.match(headerFor('preise.html'), /<a class="nav-main" href="\/preise" aria-current="page">Preise<\/a>/);
assert.match(headerFor('abzeichen.html'), /<a class="nav-main nav-end" href="\/abzeichen" aria-current="page">/);
assert.ok(!headerFor('404.html').includes('href="/ueber-uns"'), 'Über uns gehört in den Footer, nicht in die Kopfzeile');
assert.match(headerFor('admin.html', 'href="/login?next=admin" data-account'), /href="\/login\?next=admin" data-account/);
assert.ok(!headerFor('404.html').includes('href="/unternehmen"'), 'Für Firmen gehört in den Footer und auf die Preise-Seite, nicht in die Kopfzeile');
for (const item of ['/preise', '/xchange', '/mitglieder', '/vorlagen', '/blog', '/abzeichen', '/login#registrieren']) {
  assert.ok(headerFor('404.html').includes(`href="${item}"`), 'Menüpunkt fehlt: ' + item);
}
for (const item of ['/demo', '/matching']) {
  assert.ok(!headerFor('404.html').includes(`href="${item}"`), item + ' gehört in Startseite und Footer, nicht in die Kopfzeile');
}
assert.match(headerFor('blog.html'), /<a class="nav-main" href="\/blog" aria-current="page">Blog<\/a>/);
console.log('PASS: Kopfzeile auf allen Seiten gleich');
