// Creator-Abzeichen auf der Karte (public/xcard.js, Stil in xcard.css und home.css, Story-Bild in card-story.js).
// is_creator kommt aus get_member_cards() / get_public_card() (Migration 20261209130000_creator_abzeichen.sql).
// Läuft ohne Browser: node tests/xcard-creator.cjs
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const root = path.resolve(__dirname, '../public');
const win = {};
vm.runInContext(fs.readFileSync(path.join(root, 'xcard.js'), 'utf8'), vm.createContext({ window: win, document: {} }));
const card = (c) => win.XyntalCardHtml({ name: 'Nora', handle: 'nora', role: 'Design', ...c }, { t: (s) => s });
const badges = (h) => /<span class="mc-badges">([\s\S]*?)<\/span>\s*<\/div>/.exec(h)[1];
const CREATOR = /<span class="mc-badge mc-badge-creator" data-no-i18n><svg viewBox="0 0 24 24" aria-hidden="true">[\s\S]*?<\/svg>Creator<\/span>/;

// Nur bei is_creator === true
assert.match(card({ is_creator: true }), CREATOR);
for (const v of [false, undefined, 'true', 1]) assert.doesNotMatch(card({ is_creator: v }), /mc-badge-creator/, `is_creator ${v}`);

// Reihenfolge: Admin (außerhalb der Liste) → Creator → Early Access / Beta-Tester
const h = card({ is_creator: true, is_beta_tester: true });
assert.ok(badges(h).indexOf('mc-badge-creator') < badges(h).indexOf('Early Access'), 'Creator vor Early Access');
assert.ok(badges(h).indexOf('mc-badge-creator') < badges(h).indexOf('mc-badge-beta-tester'), 'Creator vor Beta-Tester');
assert.match(badges(h).trim(), /^<span class="mc-badge mc-badge-creator"/, 'Creator steht vorn in .mc-badges');

// Auch bei Admins, nach dem Admin-Abzeichen
const a = card({ is_creator: true, is_admin: true });
assert.match(a, CREATOR);
assert.ok(a.indexOf('mc-badge-admin') < a.indexOf('mc-badge-creator'), 'Admin vor Creator');

// Vor Snowman und Egg (Sonderkarten über Handle bzw. Id)
for (const c of [{ handle: 'schneemann' }, { handle: 'maxim' }]) {
  const s = badges(card({ ...c, is_creator: true }));
  const special = s.search(/mc-badge-(snowman|egg)/);
  assert.ok(special > 0 && s.indexOf('mc-badge-creator') < special, `Creator vor Snowman/Egg (${c.handle})`);
}

// Stil an beiden Stellen, an denen mc-badge-beta-tester gestylt ist
for (const f of ['xcard.css', 'home.css']) {
  const css = fs.readFileSync(path.join(root, f), 'utf8');
  assert.match(css, /\.mc-badge-creator \{[^}]*display: inline-flex/, f);
  assert.match(css, /\.mc-badge-creator svg \{/, f);
}
// Story-Bild und Editor reichen is_creator durch
assert.match(fs.readFileSync(path.join(root, 'card-story.js'), 'utf8'), /creator: c\.is_creator === true/);
assert.match(fs.readFileSync(path.join(root, 'card-story.js'), 'utf8'), /if \(m\.creator\) badges\.push\(\{ text: "Creator"/);
assert.match(fs.readFileSync(path.join(root, 'meine-karte.js'), 'utf8'), /is_creator: flag\("is_creator"\)/);

console.log('xcard-creator ok');
