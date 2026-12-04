// Bewerbungsformular fürs Xchange-Team (public/xchange.js): Zugang (angemeldet, Discord verknüpft, E-Mail bestätigt),
// Prüfung der Angaben, Link, Einordnung der Server-Antwort, Absenden mit dem Access-Token der Sitzung,
// dazu: jedes Feld der Seite kommt im Skript vor, und jeder deutsche Text des Formulars steht im Wörterbuch.
// Läuft ohne Browser: node tests/xchange-team.cjs
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), assert = require('node:assert/strict');
const root = path.resolve(__dirname, '../public');
const win = {};
const ctx = vm.createContext({ window: win, matchMedia: () => ({ matches: true }),
  document: { querySelectorAll: () => [], querySelector: () => null, getElementById: () => null, documentElement: { classList: { add() {} } } } });
vm.runInContext(fs.readFileSync(path.join(root, 'xchange.js'), 'utf8'), ctx);
const { validate, normalizeLink, classify, countText, endpoint, headers, payload, access, linkFrom, ROLES, MSG } = win.XyntalXchangeTeam;

const good = { role: 'creator', name: ' Lena ', age_group: '16-17', hours: '3-5',
  motivation: 'x'.repeat(80), role_answer: 'Ein Video über die erste Pitch-Session.', experience: 'egal', link: '', consent: true };
let r = validate(good);
assert.equal(Object.keys(r.errors).join(), '', 'gültige Bewerbung als Content Creator ab 16');
assert.equal(r.values.name, 'Lena'); assert.equal(r.values.email, undefined, 'keine E-Mail aus dem Formular'); assert.equal(r.values.discord, undefined, 'kein Discord aus dem Formular');
assert.equal(r.values.experience, '', 'Erfahrungsfeld gibt es nur bei der Moderation');

// Pflichtfelder: leer -> je ein Fehler mit dem vorgesehenen Text
r = validate({});
assert.equal(Object.keys(r.errors).sort().join(), 'age_group,consent,hours,motivation,name,role');
assert.equal(validate({ ...good, motivation: 'x'.repeat(79) }).errors.motivation, MSG.motivation);
assert.equal(validate({ ...good, motivation: '😀'.repeat(79) }).errors.motivation, MSG.motivation, 'Emoji zählen wie in der Datenbank als ein Zeichen');
assert.equal(validate({ ...good, role_answer: '   ' }).errors.role_answer, MSG.role_answer);
assert.equal(validate({ ...good, consent: false }).errors.consent, MSG.consent);
assert.equal(validate({ ...good, role: 'admin' }).errors.role, MSG.role);
assert.equal(validate({ ...good, role: 'constructor' }).errors.role, MSG.role, 'geerbte Schlüssel sind keine Rollen');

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
// Edge Function xchange-team-apply: Token abgelehnt, Funktion fehlt oder ist nicht eingerichtet
assert.equal(classify(200, null).kind, 'ok');
assert.equal(classify(403, { message: 'XCHANGE_TEAM_CAPTCHA' }).kind, 'captcha');
assert.equal(classify(403, { message: 'origin_not_allowed' }).kind, 'server');
assert.equal(classify(404, '').kind, 'setup', 'Function noch nicht auf dem Server');
assert.equal(classify(404, { message: 'Not Found' }).kind, 'setup');
assert.equal(classify(503, { message: 'captcha_not_configured' }).kind, 'setup');
assert.equal(classify(503, { message: 'not_configured' }).kind, 'setup');
assert.equal(classify(503, { message: 'captcha_unavailable' }).kind, 'server');
assert.equal(classify(502, { message: 'XCHANGE_TEAM_SERVER' }).kind, 'server');
assert.equal(classify(429, { code: '53400', message: 'XCHANGE_TEAM_RATE' }).kind, 'busy');
// Konto: nicht angemeldet, ohne Discord, E-Mail unbestätigt, gesperrt
assert.equal(classify(401, { message: 'XCHANGE_TEAM_LOGIN' }).kind, 'login');
assert.equal(classify(409, { code: '22023', message: 'XCHANGE_TEAM_NO_DISCORD' }).kind, 'no_discord');
assert.equal(classify(403, { code: '22023', message: 'XCHANGE_TEAM_EMAIL_UNCONFIRMED' }).kind, 'email_unconfirmed');
assert.equal(classify(400, { code: '22023', message: 'XCHANGE_TEAM_INVALID:account' }).kind, 'account');
assert.equal(MSG.login, 'Bitte melde dich an, um dich zu bewerben.');
assert.equal(MSG.no_discord, 'Bitte verknüpfe zuerst dein Discord-Konto mit Xyntal.');
assert.equal(MSG.email_unconfirmed, 'Bitte bestätige zuerst deine E-Mail-Adresse.');
assert.match(MSG.doneText, /^Wir melden uns per Discord-Nachricht, sobald entschieden ist\./); assert.doesNotMatch(MSG.doneText, /E-Mail|Spam/);
assert.equal(MSG.captcha, 'Die Sicherheitsprüfung hat nicht geklappt. Bitte klick noch einmal auf „Bewerbung abschicken“.');
assert.equal(MSG.captchaBlocked, 'Die Sicherheitsprüfung konnte nicht geladen werden. Prüf, ob ein Werbeblocker sie blockiert, oder schreib uns an admin@xyntal.com.');

// Absenden: an die Edge Function, mit Token; nicht mehr direkt an die Datenbankfunktion
assert.equal(endpoint({ supabaseUrl: 'https://db.xyntal.de' }), 'https://db.xyntal.de/functions/v1/xchange-team-apply');
assert.equal(endpoint({ supabaseUrl: 'https://db.xyntal.de/' }), 'https://db.xyntal.de/functions/v1/xchange-team-apply');
const sent = payload(validate({ ...good, role: 'mod_en', age_group: '18-24' }).values, 'en', 'tok-123');
assert.equal(sent.turnstile_token, 'tok-123', 'Token wird mitgeschickt');
assert.deepEqual(Object.keys(sent).sort(), ['p_age_group', 'p_consent', 'p_experience', 'p_hours', 'p_lang', 'p_link', 'p_motivation', 'p_name', 'p_role', 'p_role_answer', 'p_website', 'turnstile_token']);
assert.equal(sent.p_role, 'mod_en'); assert.equal(sent.p_consent, true); assert.equal(sent.p_lang, 'en'); assert.equal(sent.p_website, '');
assert.equal(payload(validate(good).values, 'fr', 't').p_lang, 'de');
const js = fs.readFileSync(path.join(root, 'xchange.js'), 'utf8');
assert.doesNotMatch(js, /rest\/v1\/rpc/, 'kein direkter Aufruf der Datenbankfunktion');
assert.match(js, /fetch\(endpoint\(cfg\), \{[\s\S]{0,300}headers: headers\(cfg, accessToken\),[\s\S]{0,100}JSON\.stringify\(payload\(v, document\.documentElement\.lang, token\)\)/, 'Absenden nutzt endpoint(), headers() mit Access-Token und payload() mit dem Token');
// Access-Token der Sitzung als Bearer, der anon-Schlüssel nur als apikey
assert.deepEqual(JSON.parse(JSON.stringify(headers({ supabaseKey: 'anon-key' }, 'user-jwt'))), { apikey: 'anon-key', Authorization: 'Bearer user-jwt', 'Content-Type': 'application/json' });
assert.match(js, /var accessToken = "";[\s\S]{0,300}auth\.getSession\(\)[\s\S]{0,320}if \(!accessToken\) \{ setBusy\(false\); showStatus\(MSG\.login, false, reLoginAction\); return; \}/, 'ohne Sitzung wird nichts gesendet');
assert.ok(js.indexOf('if (!accessToken)') < js.indexOf('var token = await captchaToken();'), 'ohne Sitzung wird kein Turnstile-Token verbraucht');
// Zugang aus dem Konto
assert.equal(access(null).state, 'login'); assert.equal(access({ id: 'u', is_anonymous: true }).state, 'login');
assert.equal(access({ id: 'u', email: 'a@b.de', email_confirmed_at: 'x', identities: [{ provider: 'email' }] }).state, 'discord');
assert.equal(access({ id: 'u', email: 'a@b.de', email_confirmed_at: null, identities: [{ provider: 'discord', identity_data: {} }] }).state, 'email');
assert.equal(access({ id: 'u', email: '', email_confirmed_at: 'x', identities: [{ provider: 'discord', identity_data: {} }] }).state, 'email');
let a = access({ id: 'u', email: 'Lena@Example.invalid', email_confirmed_at: 'x', identities: [{ provider: 'email' }, { provider: 'discord', identity_data: { full_name: 'lena.builds', custom_claims: { global_name: ' Lena\u0007 B. ' } } }] });
assert.equal(a.state, 'ok'); assert.equal(a.discordName, 'Lena B.'); assert.equal(a.email, 'lena@example.invalid');
assert.equal(access({ id: 'u', email: 'a@b.de', email_confirmed_at: 'x', identities: [{ provider: 'discord', identity_data: { full_name: 'lena.builds' } }] }).discordName, 'lena.builds');
assert.equal(access({ id: 'u', email: 'a@b.de', email_confirmed_at: 'x', identities: [{ provider: 'discord', identity_data: { global_name: 'N'.repeat(70) } }] }).discordName.length, 64);
// my_xchange_discord(): zählt auch die Desktop-App-Verknüpfung; ohne Funktion Rückfall auf die Identitäten
const confirmed = { id: 'u', email: 'a@b.de', email_confirmed_at: 'x', identities: [{ provider: 'email' }] };
assert.equal(access(confirmed, { linked: true, discord_name: '' }).state, 'ok', 'App-Verknüpfung zählt');
assert.equal(access(confirmed, { linked: true, discord_name: '' }).discordName, 'Discord', 'App ohne Namen');
assert.equal(access(confirmed, { linked: true, discord_name: 'Lena' }).discordName, 'Lena');
assert.equal(access({ ...confirmed, identities: [{ provider: 'discord', identity_data: { full_name: 'x' } }] }, { linked: false, discord_name: '' }).state, 'discord', 'Antwort der Datenbank gilt');
assert.equal(access(confirmed, null).state, 'discord', 'ohne Funktion: nur Identitäten');
assert.equal(access({ ...confirmed, email_confirmed_at: null }, { linked: true, discord_name: 'x' }).state, 'email');
assert.equal(access(null, { linked: true }).state, 'login');
assert.deepEqual(JSON.parse(JSON.stringify(linkFrom({ data: [{ linked: true, discord_name: 'Lena' }], error: null }))), { linked: true, discord_name: 'Lena' });
assert.deepEqual(JSON.parse(JSON.stringify(linkFrom({ data: [{ linked: false, discord_name: null }], error: null }))), { linked: false, discord_name: '' });
assert.equal(linkFrom({ data: null, error: { code: 'PGRST202' } }), null, 'Funktion fehlt: Rückfall');
assert.equal(linkFrom(null), null); assert.equal(linkFrom({ data: [], error: null }), null); assert.equal(linkFrom({ data: [{ linked: 'ja' }] }), null);
assert.match(js, /client\.rpc\("my_xchange_discord"\)/, 'Zugang über my_xchange_discord');
assert.doesNotMatch(js, /discord_id/, 'das Formular kennt keine Discord-Kennung');
// Sitzung beim Absenden abgelaufen: Formular bleibt, Meldung mit „Neu anmelden“, Eingaben werden vorher gesichert
assert.equal(MSG.reLogin, 'Neu anmelden');
assert.match(js, /if \(!accessToken\) \{ setBusy\(false\); showStatus\(MSG\.login, false, reLoginAction\); return; \}/);
assert.match(js, /if \(result\.kind === "login"\) \{ showStatus\(MSG\.login, false, reLoginAction\); return; \}/);
assert.match(js, /var reLoginAction = \{ label: MSG\.reLogin, href: loginHref\(location\.pathname\), onClick: leaving \}/);
assert.match(js, /function leaving\(\) \{ saveDraft\(\); remember\(\); \}/); assert.match(js, /a\.addEventListener\("click", leaving\)/, 'Gate-Knöpfe sichern den Entwurf');
const draftFields = /DRAFT_FIELDS = (\[[^\]]*\])/.exec(js);
assert.ok(draftFields && !JSON.parse(draftFields[1]).includes('website'), 'Honeypot wird nicht gesichert');
assert.deepEqual(JSON.parse(draftFields[1]).sort(), ['age_group', 'experience', 'hours', 'link', 'motivation', 'name', 'role', 'role_answer']);
assert.match(js, /sessionStorage\.setItem\(DRAFT_KEY/); assert.match(js, /Date\.now\(\) - Number\(d\.at\) < RETURN_MAX_MS/, 'Entwurf höchstens 30 Minuten');
assert.match(js, /function finish\(\) \{[\s\S]{0,200}dropDraft\(\);/, 'nach dem Absenden gelöscht');
assert.match(MSG.gateDiscord, /Komm danach auf diese Seite zurück, deine Eingaben bleiben gespeichert\.$/);
// Admin: Texte zum Entzug und gesperrte/gelöschte Konten
assert.match(adminSrc, /Bei Ablehnung schreibt der Bot der Person\. Eine Team-Rolle, die er für diese Bewerbung vergeben hat, nimmt er wieder weg; von Hand vergebene Rollen bleiben\./);
assert.doesNotMatch(adminSrc, /Bei Ablehnung wird keine Rolle entzogen/);
assert.match(adminSrc, /Konto gesperrt\/gelöscht – keine Rolle/); assert.match(adminSrc, /Rolle konnte nicht entzogen werden/);
assert.match(adminSrc, /Der Bot ändert dann nichts; eine vergebene Team-Rolle bleibt bestehen\./);
// Name und Adresse nur als Text, Anmelde-Links mit Rücksprung zur Seite
assert.match(js, /whoEl\.textContent = info\.discordName \+ " \(" \+ info\.email \+ "\)"/); assert.doesNotMatch(js, /\.innerHTML\s*=/);
assert.match(js, /btn\(MSG\.gateLoginBtn, loginHref\(location\.pathname\), true\), btn\(MSG\.gateSignupBtn, loginHref\(location\.pathname, "#registrieren"\), false\)/);
// deutsch zurück auf /xchange, auf /en/xchange zurück auf die englische Adresse
const { loginHref } = win.XyntalXchangeTeam;
assert.equal(loginHref('/xchange'), '/login?next=xchange'); assert.equal(loginHref('/xchange', '#registrieren'), '/login?next=xchange#registrieren');
assert.equal(loginHref('/xchange.html'), '/login?next=xchange'); assert.equal(loginHref('/english'), '/login?next=xchange');
assert.equal(loginHref('/en/xchange'), '/login?next=en/xchange'); assert.equal(loginHref('/en/xchange', '#registrieren'), '/login?next=en/xchange#registrieren'); assert.match(js, /"\/profil#sicherheit"/);
assert.match(js, /c\.auth\.getUser\(\)/, 'Zugang über getUser (Server), nicht nur aus dem Speicher');
assert.match(js, /action: "xchange_team"/); assert.match(js, /appearance: "interaction-only"/);
assert.match(js, /if \(!token\) \{[\s\S]{0,200}captcha\.blocked \? MSG\.captchaBlocked : MSG\.captcha/, 'ohne Token wird nichts gesendet');
assert.ok(js.indexOf('var token = await captchaToken();') < js.indexOf('fetch(endpoint(cfg)'), 'erst das Token, dann senden');
assert.match(js, /captchaReset\(\); \/\/ das Token ist verbraucht/, 'nach einem Fehler ein neues Token');
// Das Skript von Cloudflare wird nicht mit der Seite geladen, sondern erst beim Formular
assert.doesNotMatch(fs.readFileSync(path.join(root, 'xchange.html'), 'utf8'), /challenges\.cloudflare\.com/);
assert.match(js, /form\.addEventListener\("focusin", captchaWarm, \{ once: true \}\)/); assert.match(js, /captchaSeen\.observe\(form\)/);
console.log('PASS: Prüfung der Bewerbung, Moderation ab 18, Link nur http(s), Server-Antworten, Absenden über die Edge Function mit Token');

// Seite: Felder, Sprungziele, keine veralteten Aussagen
function visibleTeam(h) { return h.slice(h.indexOf('id="team"'), h.indexOf('</section>', h.indexOf('id="team"'))); }
const html = fs.readFileSync(path.join(root, 'xchange.html'), 'utf8');
for (const name of ['role', 'name', 'age_group', 'hours', 'motivation', 'role_answer', 'experience', 'link', 'consent', 'website'])
  assert.match(html, new RegExp(`name="${name}"`), 'Feld ' + name);
for (const name of ['email', 'discord']) assert.doesNotMatch(html, new RegExp(`name="${name}"`), 'Feld entfernt: ' + name);
for (const id of ['team', 'bewerbung', 'xc-team-form', 'xt-done', 'xt-summary', 'xt-status', 'xt-captcha', 'xt-gate']) assert.ok(html.includes(`id="${id}"`), 'id ' + id);
assert.match(html, /<form class="xc-form" id="xc-team-form"[^>]* hidden>/, 'Formular erst nach der Prüfung des Zugangs sichtbar');
assert.match(html, /<b data-team-who data-no-i18n><\/b>/, 'Discord-Name und Adresse werden nicht übersetzt');
assert.match(html, /Rückmeldung per Discord-Nachricht/); assert.match(html, /Team-Rolle auf dem Server, danach/);
assert.doesNotMatch(visibleTeam(html), /melden wir uns per E-Mail|Hierhin schicken wir/);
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
// Keine Abo-Stufen, Preise oder Tarife mehr auf der Seite (Xyntal Pro nur als Vorteil der Moderation)
const visible = html.slice(html.indexOf('<main'), html.indexOf('</main>'));
assert.doesNotMatch(visible, /Builder|Founder Lounge|Inner Circle|Ultra|€|Tarif|Stufe|Abo\b|\/preise|Xyntal Plus|Mit Plus|ab Plus|Tage Plus/, 'keine Stufen, Preise, Tarife');
assert.equal(visible.match(/Xyntal Pro/g).length, 2, 'Xyntal Pro nur beim Vorteil der Moderation (Karte und Vergütungshinweis)');
for (const gone of ['id="stufen"', 'id="inhalte"', 'id="bibliothek"', 'href="#stufen"']) assert.ok(!html.includes(gone), gone);
assert.match(html, /<a class="xc-btn xc-btn--ghost" href="#team">Im Team mitmachen<\/a>/);
assert.match(html, /<summary>Kostet Xchange etwas\?<\/summary><p>Nein\. Der Server ist kostenlos, du brauchst nur ein Xyntal-Konto, ein Free-Konto reicht\.<\/p>/);
assert.doesNotMatch(html, /name="description" content="[^"]*(Pitch|Mastermind|Intros)/);
assert.doesNotMatch(html, /inaktiv|rausgeworfen|gekickt/i, 'keine Aussage über das Entfernen inaktiver Mitglieder');
assert.ok(html.indexOf('id="xc-active"') > html.indexOf('id="xc-join"') && html.indexOf('id="xc-active"') < html.indexOf('class="xc-steps"'), 'Hinweis „für Leute, die mitmachen“ vor den Schritten');
// Jede Klasse aus xchange.html, die mit xc- beginnt, hat eine Regel, und entfernte Abschnitte haben keine mehr
const css = fs.readFileSync(path.join(root, 'xchange.css'), 'utf8');
assert.doesNotMatch(css, /\.xc-(tier|plans|offer|lib|formats|pill|status|role|big)\b/, 'CSS der entfernten Abschnitte ist weg');

// Wörterbuch: jeder Text des Skripts und der neue Zähler haben eine englische Fassung
const w = {}; vm.runInNewContext(fs.readFileSync(path.join(root, 'i18n-en.js'), 'utf8'), { window: w });
const texts = [...Object.values(MSG), 'Du bewirbst dich als', 'Im Team mitmachen', 'Was als Nächstes kommt', 'Mehr ist geplant.', 'Ein Konto, automatisch freigeschaltet.',
  'Wir planen weitere Funktionen für Xchange und arbeiten gerade an der Umsetzung. Sobald etwas startet, steht es auf dem Server in #announcements.',
  'Nein. Der Server ist kostenlos, du brauchst nur ein Xyntal-Konto, ein Free-Konto reicht.', 'Xyntal Pro gratis, solange du aktiv moderierst',
  'Xchange ist für Leute, die mitmachen.', 'Mitmachen statt nur dabei sein.', 'Xchange lebt von Leuten, die sich einbringen: fragen, antworten, Feedback geben.'];
for (const role of Object.values(ROLES)) texts.push(role.label, role.placeholder, role.link, role.linkHelp, role.help);
for (const de of texts.filter(Boolean)) assert.equal(typeof w.XYNTAL_EN[de], 'string', 'fehlt im Wörterbuch: ' + de);
const pattern = w.XYNTAL_EN_PATTERNS.find(([re]) => re.test('12 von mindestens 80 Zeichen'));
assert.equal(pattern[1]('', '12', '80'), '12 of at least 80 characters');
for (const key of ['xchange.bewerbung-abschicken', 'xchange.rolle-waehlen', 'xchange.datenschutzerklaerung']) assert.ok(w.XYNTAL_EN[key] && html.includes(`data-i18n-key="${key}"`), key);
assert.equal(w.XYNTAL_EN['Optional: Discord verknüpfen'], undefined, 'alter Eintrag entfernt');
for (const old of ['Stufen ansehen', 'Die Stufen', 'Was du für dein Geld bekommst.', 'Kann ich ohne Geld in die Founder Lounge?']) assert.equal(w.XYNTAL_EN[old], undefined, 'entfernt: ' + old);
assert.equal(w.XYNTAL_EN['Nein. Der Server ist kostenlos, du brauchst nur ein Xyntal-Konto, ein Free-Konto reicht.'], 'No. The server is free, you just need a Xyntal account. A free account is enough.');
assert.equal(w.XYNTAL_EN['Im Team mitmachen'], 'Join the team');
assert.equal(w.XYNTAL_EN[MSG.captcha], 'The security check didn\'t work. Please click “Send application” again.');
assert.equal(w.XYNTAL_EN['xchange.dabei'], 'to join'); assert.ok(html.includes('<li><b>Kostenlos</b><span data-i18n-key="xchange.dabei">dabei</span></li>'));
assert.doesNotMatch(html, /Kostenlos starten/);
// Xchange-Block des Wörterbuchs: keine alten Abo-Begriffe, und kein Eintrag, den weder eine Seite noch ein Skript nutzt
const dictSrc = fs.readFileSync(path.join(root, 'i18n-en.js'), 'utf8').split('\n');
const from = dictSrc.findIndex((l) => l.trim() === '// Xchange (/xchange)'), second = dictSrc.findIndex((l) => l.startsWith('  // Xchange: Konto-Pflicht'));
const to = dictSrc.findIndex((l, i) => i > second && (l.startsWith('  //') || l.startsWith('}')));
assert.ok(from > 0 && second > from && to > second, 'Xchange-Block gefunden');
const block = dictSrc.slice(from + 1, to).filter((l) => /^  "/.test(l));
assert.ok(block.length > 100, 'Xchange-Block hat Einträge');
for (const line of block) assert.doesNotMatch(line, /Builder|Founder Lounge|Inner Circle|€|Tarif|Demo Day|Mastermind|Pitch-Session/, 'alter Abo-Begriff im Xchange-Block: ' + line.slice(0, 80));
const pageText = ['xchange.html', 'xchange.js'].map((f) => fs.readFileSync(path.join(root, f), 'utf8').replace(/&amp;/g, '&').replace(/\s+/g, ' ')).join('\n');
for (const line of block) {
  const key = JSON.parse(/^  ("(?:[^"\\]|\\.)*"): /.exec(line)[1]);
  assert.ok(pageText.includes(key), 'verwaister Eintrag im Xchange-Block: ' + key.slice(0, 80));
}
// Suche und Profil nennen keine Stufen mehr
assert.doesNotMatch(fs.readFileSync(path.join(root, 'site-search.js'), 'utf8'), /builder|founder lounge|inner circle/i);
assert.doesNotMatch(fs.readFileSync(path.join(root, 'profil.html'), 'utf8'), /Xchange-Server deinen Tarif/);
console.log('PASS: Seite (Felder, Sprungziele, Pflicht-Texte) und Wörterbuch');
