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
  ['en', '/en'], ['en/index', '/en'], ['en/preise', '/en/preise'], ['en/xchange', '/en/xchange'], ['en/ueber-uns', '/en/ueber-uns'],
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

console.log('PASS: Rücksprung nach der Anmeldung (login.js next, Konto-Menü, englische Seiten)');
