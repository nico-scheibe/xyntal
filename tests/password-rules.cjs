// Passwort-Regeln der Website (public/password-rules.js). Gleiche Fälle wie
// der App-Server (xyntal-app-windows/server/test/passwordPolicy.test.mjs).
// Start: node tests/password-rules.cjs
const assert = require("node:assert/strict");
const P = require("../public/password-rules.js");

const failed = (pw, email, name) => {
  const r = P.check(pw, email, name);
  return P.RULES.map((x) => x.id).filter((id) => !r[id]);
};

assert.deepEqual(failed("Blau-Wal-42"), []);
assert.deepEqual(failed("Grüne-Äpfel-9"), []);
assert.deepEqual(failed("Ab1!"), ["length"]);
assert.deepEqual(failed("blau-wal-42"), ["case"]);
assert.deepEqual(failed("ärger-über-9"), ["case"]);
assert.deepEqual(failed("Blau-Wal-xy"), ["digit"]);
assert.deepEqual(failed("BlauWal4242"), ["symbol"]);
assert.deepEqual(failed("Blau Wal 42"), ["symbol"]);
assert.deepEqual(failed("Blau€Wal§42"), ["symbol"]);
assert.deepEqual(failed("Passwort123!"), ["guess"]);
assert.deepEqual(failed("Qwertz-2024!"), ["guess"]);
assert.deepEqual(failed("aaaaaaaaaA1!"), ["guess"]);
assert.deepEqual(failed("Lena-Berg-1990", "lena.berg@example.com", "Lena Berg"), ["guess"]);
assert.deepEqual(failed("Blau-Wal-42", "lena.berg@example.com", "Lena Berg"), []);

assert.equal(P.level(""), 0);
assert.equal(P.level("abc"), 1);
assert.equal(P.level("BlauWal4242"), 2);
assert.equal(P.level("Blau-Wal-42"), 3);
assert.equal(P.level("Blau-Wal-42-und-mehr"), 4);
assert.equal(P.allMet("Blau-Wal-42"), true);
assert.equal(P.allMet("Passwort123!"), false);

// Jede Regel hat eine englische Übersetzung
global.window = {};
require("../public/i18n-en.js");
for (const rule of P.RULES) assert.ok(window.XYNTAL_EN[rule.text], `EN fehlt: ${rule.text}`);
for (const s of ["Passwort-Stärke", "Schwach", "Mittel", "Gut", "Stark", "erfüllt", "fehlt noch", "Dein Passwort erfüllt noch nicht alle Anforderungen."]) {
  assert.ok(window.XYNTAL_EN[s], `EN fehlt: ${s}`);
}
console.log("password-rules: ok");
