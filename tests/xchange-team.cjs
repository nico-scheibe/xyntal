// Bewerbungsformular fürs Xchange-Team (public/xchange.js): Prüfung der Angaben, Link, Einordnung der Server-Antwort,
// dazu: jedes Feld der Seite kommt im Skript vor, und jeder deutsche Text des Formulars steht im Wörterbuch.
// Läuft ohne Browser: node tests/xchange-team.cjs
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), assert = require('node:assert/strict');
const root = path.resolve(__dirname, '../public');
const win = {};
const ctx = vm.createContext({ window: win, matchMedia: () => ({ matches: true }),
  document: { querySelectorAll: () => [], querySelector: () => null, getElementById: () => null, documentElement: { classList: { add() {} } } } });
vm.runInContext(fs.readFileSync(path.join(root, 'xchange.js'), 'utf8'), ctx);
const { validate, normalizeLink, classify, countText, ROLES, MSG } = win.XyntalXchangeTeam;

const good = { role: 'creator', name: ' Lena ', email: ' Lena@Example.invalid ', discord: '@lena.builds', age_group: '16-17', hours: '3-5',
  motivation: 'x'.repeat(80), role_answer: 'Ein Video über die erste Pitch-Session.', experience: 'egal', link: '', consent: true };
let r = validate(good);
assert.equal(Object.keys(r.errors).join(), '', 'gültige Bewerbung als Content Creator ab 16');
assert.equal(r.values.email, 'lena@example.invalid'); assert.equal(r.values.name, 'Lena'); assert.equal(r.values.discord, 'lena.builds');
assert.equal(r.values.experience, '', 'Erfahrungsfeld gibt es nur bei der Moderation');

// Pflichtfelder: leer -> je ein Fehler mit dem vorgesehenen Text
r = validate({});
assert.equal(Object.keys(r.errors).sort().join(), 'age_group,consent,discord,email,hours,motivation,name,role');
assert.equal(r.errors.email, MSG.emailEmpty);
assert.equal(validate({ ...good, email: 'lena@' }).errors.email, MSG.emailInvalid);
assert.equal(validate({ ...good, motivation: 'x'.repeat(79) }).errors.motivation, MSG.motivation);
assert.equal(validate({ ...good, motivation: '😀'.repeat(79) }).errors.motivation, MSG.motivation, 'Emoji zählen wie in der Datenbank als ein Zeichen');
assert.equal(validate({ ...good, role_answer: '   ' }).errors.role_answer, MSG.role_answer);
assert.equal(validate({ ...good, consent: false }).errors.consent, MSG.consent);
assert.equal(validate({ ...good, role: 'admin' }).errors.role, MSG.role);
assert.equal(validate({ ...good, role: 'constructor' }).errors.role, MSG.role, 'geerbte Schlüssel sind keine Rollen');
assert.equal(validate({ ...good, discord: 'a b' }).errors.discord, MSG.discord);

// Moderation erst ab 18, Creator und Design ab 16
for (const role of ['mod_de', 'mod_en']) {
  assert.equal(validate({ ...good, role }).errors.age_group, MSG.ageMod, role + ' mit 16–17');
  assert.equal(validate({ ...good, role, age_group: '18-24' }).errors.age_group, undefined, role + ' ab 18');
  assert.equal(validate({ ...good, role, age_group: '18-24' }).values.experience, 'egal');
}
assert.equal(validate({ ...good, role: 'design', link: 'behance.net/lena' }).errors.age_group, undefined);
assert.equal(ROLES.mod_en.help, 'Antworte gern auf Englisch.'); assert.equal(ROLES.mod_de.help, undefined);

// Link: bei Design Pflicht, sonst freiwillig; nur http(s)
assert.equal(validate({ ...good, role: 'design' }).errors.link, MSG.linkEmpty);
assert.equal(validate({ ...good, role: 'design', link: 'behance.net/lena' }).values.link, 'https://behance.net/lena');
assert.equal(validate({ ...good, link: 'javascript:alert(1)' }).errors.link, MSG.linkInvalid);
assert.equal(normalizeLink(''), ''); assert.equal(normalizeLink('HTTPS://Example.invalid/a?b=1'), 'HTTPS://Example.invalid/a?b=1');
for (const bad of ['https:///xyntal.com@evil.example', 'https://\\/xyntal.com@evil.example', 'https://\\\\xyntal.com@evil.example', '/xyntal.com@evil.example', 'https:////evil.example', 'https://xyntal.com@evil.example/x', 'xyntal.com@evil.example', 'https://user:pw@evil.example', 'javascript:alert(1)', 'data:text/html,x', 'ftp://example.invalid/x', 'https://ohnepunkt', 'https://a.b/<script>', 'ein satz ohne link', 'x'.repeat(300) + '.de'])
  assert.equal(normalizeLink(bad), null, bad.slice(0, 30));

assert.equal(normalizeLink('https://a.example/x?mail=a@b.de'), 'https://a.example/x?mail=a@b.de', '@ hinter dem Host ist erlaubt');
// Leerraum, auch geschützt und unsichtbar: zählt nicht als Inhalt
assert.equal(validate({ ...good, name: '\u00a0\u200b\u3000' }).errors.name, MSG.name);
assert.equal(validate({ ...good, discord: 'a\u00a0b' }).errors.discord, MSG.discord);
assert.equal(validate({ ...good, role_answer: '\u2003\ufeff\u200b' }).errors.role_answer, MSG.role_answer);
assert.equal(validate({ ...good, motivation: '\u00a0'.repeat(90) }).errors.motivation, MSG.motivation);
assert.equal(validate({ ...good, motivation: 'a' + ' \u200b'.repeat(45) + 'b' }).errors.motivation, MSG.motivation, 'Leerraum-Folgen zählen als ein Zeichen');
assert.equal(validate({ ...good, motivation: 'Wort '.repeat(17) }).errors.motivation, undefined);
assert.equal(countText('  a \n\n b  '), 3);

// Admin: teamSafeLink (public/pages/admin.js) lässt dieselben Tricks nicht anklickbar werden und liefert die normalisierte Adresse
const adminSrc = fs.readFileSync(path.join(root, 'pages/admin.js'), 'utf8');
const safeSrc = adminSrc.slice(adminSrc.indexOf('const teamSafeLink ='), adminSrc.indexOf('function renderTeam'));
const teamSafeLink = vm.runInNewContext(safeSrc + '; teamSafeLink', { URL });
for (const bad of ['https:///xyntal.com@evil.example', 'https://\\/xyntal.com@evil.example', 'https://\\\\xyntal.com@evil.example', 'https://xyntal.com@evil.example/x', 'https://user:pw@evil.example', 'javascript:alert(1)', 'http:/evil.example', 'https:evil.example', '', null, 'https://a b.example'])
  assert.equal(teamSafeLink(bad), '', 'Admin: nicht anklickbar: ' + bad);
assert.equal(teamSafeLink('https://Example.invalid/Kanal?x=a@b.de'), 'https://example.invalid/Kanal?x=a@b.de');
assert.equal(teamSafeLink('https://xn--mnchen-3ya.example/a'), 'https://xn--mnchen-3ya.example/a');
assert.equal(teamSafeLink('https://münchen.example/a'), 'https://xn--mnchen-3ya.example/a', 'Linktext ist die Adresse, wie der Browser sie versteht');
assert.match(adminSrc, /href: link, target: "_blank", rel: "noopener noreferrer nofollow" \}, link\.slice/, 'Linktext = normalisierte Adresse');

// Antwort der Schnittstelle
assert.equal(classify(204, null).kind, 'ok');
assert.equal(JSON.stringify(classify(400, { code: '22023', message: 'XCHANGE_TEAM_INVALID:age_group' })), '{"kind":"invalid","field":"age_group"}');
assert.equal(classify(400, { message: 'XCHANGE_TEAM_INVALID:gibtsnicht' }).kind, 'server');
assert.equal(classify(500, { code: '53400', message: 'XCHANGE_TEAM_RATE' }).kind, 'busy', 'Mengenbremse: neutrale Meldung, nicht „du hast schon …“');
assert.equal(classify(429, '').kind, 'busy');
assert.ok(MSG.busy && MSG.busy !== MSG.rate && !/admin@/.test(MSG.busy));
assert.match(MSG.setup, /admin@xyntal\.com/);
assert.equal(classify(404, { code: 'PGRST202', message: 'Could not find the function public.apply_for_xchange_team in the schema cache' }).kind, 'setup');
assert.equal(classify(500, '<html>').kind, 'server');
console.log('PASS: Prüfung der Bewerbung, Moderation ab 18, Link nur http(s), Server-Antworten');

// Seite: Felder, Sprungziele, keine veralteten Aussagen
const html = fs.readFileSync(path.join(root, 'xchange.html'), 'utf8');
for (const name of ['role', 'name', 'email', 'discord', 'age_group', 'hours', 'motivation', 'role_answer', 'experience', 'link', 'consent', 'website'])
  assert.match(html, new RegExp(`name="${name}"`), 'Feld ' + name);
for (const id of ['team', 'bewerbung', 'xc-team-form', 'xt-done', 'xt-summary', 'xt-status']) assert.ok(html.includes(`id="${id}"`), 'id ' + id);
for (const role of Object.keys(ROLES)) {
  assert.ok(html.includes(`<option value="${role}">`), 'Option ' + role);
  assert.ok(html.includes(`data-team-role="${role}"`), 'Rollenkarte wählt ' + role);
}
for (const m of html.matchAll(/aria-describedby="([^"]+)"/g)) for (const id of m[1].split(' ')) assert.ok(html.includes(`id="${id}"`), 'aria-describedby zeigt auf ' + id);
assert.doesNotMatch(html, /Optional:|Für Open nicht|ein Discord-Konto reicht/, 'Verknüpfen ist Pflicht');
assert.ok(html.indexOf('Mit deinem Xyntal-Konto verknüpfen') < html.indexOf('Regeln lesen, dich vorstellen'), 'erst verknüpfen, dann vorstellen');
// Gratis-Pro nur bei der Moderation
const card = (id) => html.slice(html.indexOf(`id="xc-job-${id}"`), html.indexOf('</article>', html.indexOf(`id="xc-job-${id}"`)));
assert.match(card('mod'), /Xyntal Pro gratis/); assert.match(card('mod'), /Ab 18;/);
for (const id of ['creator', 'design']) { assert.doesNotMatch(card(id), /Xyntal Pro/); assert.match(card(id), /Ab 16,/); }

// Wörterbuch: jeder Text des Skripts und der neue Zähler haben eine englische Fassung
const w = {}; vm.runInNewContext(fs.readFileSync(path.join(root, 'i18n-en.js'), 'utf8'), { window: w });
const texts = [...Object.values(MSG), 'Zum Profil'];
for (const role of Object.values(ROLES)) texts.push(role.label, role.placeholder, role.link, role.linkHelp, role.help);
for (const de of texts.filter(Boolean)) assert.equal(typeof w.XYNTAL_EN[de], 'string', 'fehlt im Wörterbuch: ' + de);
const pattern = w.XYNTAL_EN_PATTERNS.find(([re]) => re.test('12 von mindestens 80 Zeichen'));
assert.equal(pattern[1]('', '12', '80'), '12 of at least 80 characters');
for (const key of ['xchange.bewerbung-abschicken', 'xchange.rolle-waehlen', 'xchange.datenschutzerklaerung']) assert.ok(w.XYNTAL_EN[key] && html.includes(`data-i18n-key="${key}"`), key);
assert.equal(w.XYNTAL_EN['Optional: Discord verknüpfen'], undefined, 'alter Eintrag entfernt');
console.log('PASS: Seite (Felder, Sprungziele, Pflicht-Texte) und Wörterbuch');
