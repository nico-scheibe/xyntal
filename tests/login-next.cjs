// Rücksprung nach Anmeldung/Registrierung: ?next= in public/pages/login.js (nextTarget) und der Login-Link im
// Konto-Menü (public/account-menu.js). Englische Seiten führen zurück auf /en…, nichts führt aus der Seite hinaus.
// Aufruf: node tests/login-next.cjs
const fs = require('fs'), vm = require('vm'), assert = require('assert/strict');
const LOGIN = fs.readFileSync('public/pages/login.js', 'utf8');
const MENU = fs.readFileSync('public/account-menu.js', 'utf8');
const SERVER = fs.readFileSync('hosting/daki/server.cjs', 'utf8');

// nextTarget samt Seitenliste aus login.js herauslösen
const part = /const NEXT_EN_PAGES = [^\n]*\nfunction nextTarget\(raw\) \{[\s\S]*?\n\}\n/.exec(LOGIN);
assert(part, 'nextTarget in login.js');
const box = { String, Set };
vm.createContext(box);
vm.runInContext(part[0] + 'this.nextTarget = nextTarget; this.pages = NEXT_EN_PAGES;', box);
const { nextTarget } = box;

// dieselben englischen Seiten wie auf dem Server
const server = /const EN_PAGES = new Set\((\[[^\]]*\])\)/.exec(SERVER);
assert(server, 'EN_PAGES im Server');
assert.deepEqual([...box.pages].sort(), JSON.parse(server[1].replace(/'/g, '"')).sort(), 'Seitenliste wie EN_PAGES');

for (const [raw, want] of [
  // deutsch wie bisher
  ['index', '/index'], ['preise', '/preise'], ['profil', '/profil'], ['tarif', '/tarif'], ['meine-karte', '/meine-karte'],
  // englisch
  ['en', '/en'], ['en/index', '/en'], ['en/preise', '/en/pricing'], ['en/pricing', '/en/pricing'], ['en/xchange', '/en/xchange'], ['en/ueber-uns', '/en/ueber-uns'],
  // englisch gewünscht, aber keine englische Fassung: deutsche Adresse
  ['en/profil', '/profil'], ['en/tarif', '/tarif'], ['en/agb', '/agb'],
  // kein Ziel: Standard
  [null, null], ['', null], ['login', null], ['en/login', null], ['//evil.com', null], ['/preise', null], ['https://evil.com', null],
  ['https:', null], ['javascript:alert(1)', null], ['en/../x', null], ['en/./preise', null], ['../profil', null], ['evil.com', null],
  ['en//evil.com', null], ['en/preise/x', null], ['de/preise', null], ['Preise', null], ['EN/preise', null], ['preise?x=1', null],
  ['preise#x', null], ['%2F%2Fevil.com', null], ['en%2Fpreise', null], ['\\\\evil.com', null], ['en\\preise', null], [' preise', null],
  ['preise\n', null], ['en/', null], ['p', null], ['a'.repeat(31), null], ['en/' + 'a'.repeat(31), null],
]) assert.equal(nextTarget(raw), want, JSON.stringify(raw));

// Ergebnis bleibt auf der eigenen Seite: absoluter Pfad, ein Schrägstrich am Anfang
for (const raw of ['en', 'en/preise', 'preise']) assert.equal(new URL(nextTarget(raw), 'https://xyntal.com/login').origin, 'https://xyntal.com');

// Konto-Menü (abgemeldet): Login-Link mit dem Pfad der aktuellen Seite
const menu = /(const next = location\.pathname[^\n]*\n\s*const loginHref = [^\n]*)/.exec(MENU);
assert(menu, 'loginHref in account-menu.js');
const href = (pathname) => vm.runInNewContext(menu[1] + '; loginHref', { location: { pathname } });
for (const [pathname, want] of [
  ['/', '/login'], ['/preise', '/login?next=preise'], ['/preise.html', '/login?next=preise'], ['/login', '/login'],
  ['/en', '/login?next=en'], ['/en/', '/login?next=en'], ['/en/preise', '/login?next=en/preise'], ['/en/xchange', '/login?next=en/xchange'],
  ['/a/b', '/login'], ['/en/a/b', '/login'],
]) {
  assert.equal(href(pathname), want, pathname);
  // was das Menü baut, löst login.js wieder auf die Seite auf
  const next = new URL(want, 'https://xyntal.com').searchParams.get('next');
  if (next) assert.equal(nextTarget(next), pathname.startsWith('/en') ? (next === 'en' ? '/en' : '/' + next) : '/' + next, 'Rundweg ' + pathname);
}

// Englische Seiten: einfache Anmelde-Links (/login, /login#registrieren) bekommen ?next=en bzw. en/<seite>
const enPart = /const EN_NEXT_PAGES = [^\n]*\n\s*function enNext\(pathname\) \{[\s\S]*?\n  \}\n[\s\S]*?function addEnNext\(scope, next\) \{[\s\S]*?\n  \}\n/.exec(MENU);
assert(enPart, 'enNext/addEnNext in account-menu.js');
const enBox = { String, Set };
vm.createContext(enBox);
vm.runInContext(enPart[0] + 'this.enNext = enNext; this.addEnNext = addEnNext; this.pages = EN_NEXT_PAGES;', enBox);
assert.deepEqual([...enBox.pages].sort(), JSON.parse(server[1].replace(/'/g, '"')).sort(), 'EN-Seitenliste im Konto-Menü wie EN_PAGES');
const fakeA = (href) => ({ href, matches: (sel) => sel === 'a[href]', getAttribute() { return this.href; }, setAttribute(k, v) { assert.equal(k, 'href'); this.href = v; } });
const rewrite = (pathname, hrefs) => {
  const links = hrefs.map(fakeA);
  const next = enBox.enNext(pathname);
  if (next) enBox.addEnNext({ querySelectorAll: () => links }, next);
  return links.map((a) => a.href);
};
const PLAIN = ['/login', '/login#registrieren', '/login?next=preise', '/login?next=en#registrieren', '/en/preise', '/login/x', 'https://evil.com/login', '/login#x"y'];
for (const [pathname, want] of [
  ['/en', ['/login?next=en', '/login?next=en#registrieren']], ['/en/', ['/login?next=en', '/login?next=en#registrieren']],
  ['/en/index.html', ['/login?next=en', '/login?next=en#registrieren']],
  ['/en/preise', ['/login?next=en/preise', '/login?next=en/preise#registrieren']],
  ['/en/xchange', ['/login?next=en/xchange', '/login?next=en/xchange#registrieren']],
  // ohne englische Fassung oder deutsch: unverändert
  ['/en/profil', null], ['/en/agb', null], ['/en/login', null], ['/en/a/b', null], ['/', null], ['/preise', null], ['/login', null],
  ['/entdecken', null], ['/english', null],
]) {
  const got = rewrite(pathname, PLAIN);
  assert.deepEqual(got, want ? [...want, ...PLAIN.slice(2)] : PLAIN, pathname);
  if (want) for (const h of want) assert.equal(nextTarget(new URL(h, 'https://xyntal.com').searchParams.get('next')), pathname.replace(/\/$|\/index\.html$/, '') || '/en', 'Rundweg ' + pathname);
}
// einzelner neu eingefügter Link (Konto-Menü, MutationObserver): auch das Element selbst
const single = fakeA('/login#registrieren');
enBox.addEnNext(Object.assign(single, { querySelectorAll: () => [] }), 'en');
assert.equal(single.href, '/login?next=en#registrieren');
// läuft nach dem Konto-Menü an, auch beim späteren Laden der Seite
assert.match(MENU, /init\(\); initPartner\(\); initEnLogin\(\); \}\);/);

console.log('PASS: Rücksprung nach der Anmeldung (login.js next, Konto-Menü, englische Seiten, einfache Login-Links auf /en)');
