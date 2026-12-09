// Admin → Karten: Grund, warum eine Karte nicht in der Mitgliederliste steht (public/pages/admin-card-list.js).
// Läuft ohne Browser: node tests/admin-card-reason.cjs
const fs = require('fs'), vm = require('vm'), assert = require('assert');
const win = {};
vm.runInContext(fs.readFileSync('public/pages/admin-card-list.js', 'utf8'), vm.createContext({ window: win }));
const { cardListReason, reasonLabel, listedIdsFrom, REASON_LABELS } = win.XyntalAdminCardList;

// Antwort von get_member_cards(): nur diese Konten stehen in der Mitgliederliste
const listed = listedIdsFrom([{ user_id: 'u-ok', handle: 'lena' }, { user_id: 'u-ohne-link', handle: null }, { user_id: null }, null]);
assert.deepEqual([...listed].sort(), ['u-ohne-link', 'u-ok']);
assert.equal(listedIdsFrom(null), null, 'keine Liste: kein Status');
assert.equal(listedIdsFrom({ message: 'Fehler' }), null);

const members = new Map([
  ['u-ok', { id: 'u-ok', status: 'approved', banned: false }],
  ['u-ohne-link', { id: 'u-ohne-link', status: 'approved', banned: false }],
  ['u-abgelehnt', { id: 'u-abgelehnt', status: 'rejected', banned: true }],
  ['u-gesperrt', { id: 'u-gesperrt', status: 'approved', banned: true }],
  ['u-alter', { id: 'u-alter', status: 'pending', banned: false }],
  ['u-unklar', { id: 'u-unklar', status: 'approved', banned: false }],
]);
const reason = (card) => cardListReason(card, listed, members);

assert.equal(reason({ user_id: 'u-ok', handle: 'lena', is_public: true }), null, 'gelistet');
assert.equal(reason({ user_id: 'u-ohne-link', handle: null, is_public: false }), null, 'gelistet zählt, nicht is_public oder Wunsch-Link');
assert.equal(reason({ user_id: null, handle: 'max' }), 'no_account');
assert.equal(reason({ handle: 'max' }), 'no_account', 'user_id fehlt ganz');
assert.equal(reason({ user_id: 'u-abgelehnt', handle: 'tom' }), 'rejected', 'abgelehnt geht vor gesperrt');
assert.equal(reason({ user_id: 'u-gesperrt', handle: 'ali' }), 'banned');
assert.equal(reason({ user_id: 'u-alter', handle: 'mia' }), 'age');
assert.equal(reason({ user_id: 'u-alter', handle: 'mia', admin_hidden: true }), 'hidden', 'von einem Admin ausgeblendet');
assert.equal(reason({ user_id: 'u-gesperrt', handle: 'ali', admin_hidden: true }), 'banned', 'gesperrt geht vor ausgeblendet');
assert.equal(reason({ user_id: 'u-unklar', handle: null }), 'unknown');
assert.equal(reason({ user_id: 'u-unklar', handle: '' }), 'unknown', 'leerer Wunsch-Link zählt als keiner');
console.log('PASS: gelistet, no_account, rejected, banned, age, unknown – erste zutreffende Regel');

// Kein Eintrag aus admin_members() zu dieser user_id: nicht abstürzen, weiter zur nächsten Regel
assert.equal(reason({ user_id: 'u-fremd', handle: 'neu' }), 'age');
assert.equal(reason({ user_id: 'u-fremd' }), 'unknown');
assert.equal(cardListReason({ user_id: 'u-gesperrt', handle: 'ali' }, listed, null), 'age', 'ohne Member-Daten');
assert.equal(cardListReason({ user_id: 'u-ok' }, null, members), 'unknown', 'ohne Liste gilt nichts als gelistet');
assert.equal(cardListReason(null, listed, members), 'no_account');
assert.equal(cardListReason({ user_id: 'u-gesperrt', handle: 'ali' }, listed, new Map([['u-gesperrt', { status: 'approved', banned: 'true' }]])), 'age', 'gesperrt nur bei banned === true');
console.log('PASS: fehlende Member-Einträge und fehlende Daten');

// Texte: jeder Code hat einen Text, gelistet hat keinen
assert.deepEqual(Object.keys(REASON_LABELS).sort(), ['age', 'banned', 'hidden', 'no_account', 'rejected', 'unknown']);
assert.equal(reasonLabel('no_account'), 'Kein Konto verknüpft');
assert.equal(reasonLabel('rejected'), 'Profil abgelehnt');
assert.equal(reasonLabel('banned'), 'Konto gesperrt');
assert.equal(reasonLabel('age'), 'Altersnachweis fehlt (kein Geburtsdatum oder unter 16)');
assert.equal(reasonLabel('unknown'), 'Grund nicht eindeutig (kein Wunsch-Link oder Altersnachweis fehlt)');
assert.equal(reasonLabel(null), ''); assert.equal(reasonLabel('gibt-es-nicht'), '');

// Englisch: jeder Text und der Filter-Chip stehen im Wörterbuch der Seite (public/i18n-en.js)
const i18n = { window: {} };
vm.runInContext(fs.readFileSync('public/i18n-en.js', 'utf8'), vm.createContext(i18n));
const dict = i18n.window.XYNTAL_EN, patterns = i18n.window.XYNTAL_EN_PATTERNS;
for (const text of [...Object.values(REASON_LABELS), 'In der Mitgliederliste', 'Nicht in der Mitgliederliste']) assert(dict[text], 'Übersetzung fehlt: ' + text);
const chip = patterns.find(([re]) => re.test('Nicht in der Mitgliederliste (2)'));
assert.equal(chip[1](...'Nicht in der Mitgliederliste (2)'.match(chip[0])), 'Not in the member list (2)');
console.log('PASS: Texte je Grund und englische Übersetzungen');
