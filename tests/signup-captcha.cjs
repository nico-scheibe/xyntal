// Bot-Schutz der Konto-Anlage (supabase/functions/check-signup-captcha/decide.mjs):
// Der Auth-Hook „before user created“ prüft die Selbst-Registrierung per E-Mail/Telefon gegen
// Cloudflare Turnstile, lässt bekannte OAuth-Anbieter durch und lehnt jeden anderen Anbieter ab. Ohne Netz: fetch ist nachgebaut.
// Start: node tests/signup-captcha.cjs
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const SECRET = 'test-secret';
const TOKEN = 'test-token';
const ENV = { TURNSTILE_SECRET_KEY: SECRET, TURNSTILE_HOSTNAMES: '' };

const payload = (user = {}, metadata = {}) => ({
  metadata: { uuid: '8b34dcdd-9df1-4c10-850a-b3277c653040', time: '2026-11-30T12:00:00Z', name: 'before-user-created', ip_address: '203.0.113.7', ...metadata },
  user: {
    id: 'ff7fc9ae-3b1b-4642-9241-64adb9848a03', aud: 'authenticated', role: '', email: 'neu@example.com', phone: '',
    app_metadata: { provider: 'email', providers: ['email'] },
    user_metadata: { name: 'Neu', turnstile_token: TOKEN },
    identities: [], created_at: '0001-01-01T00:00:00Z',
    ...user,
  },
});

// fetch-Ersatz: merkt sich die Aufrufe und antwortet wie Cloudflare
function cloudflare(answer, { status = 200 } = {}) {
  const calls = [];
  const fn = async (url, init) => {
    calls.push({ url, init, form: new URLSearchParams(init.body) });
    if (answer instanceof Error) throw answer;
    return { ok: status >= 200 && status < 300, status, json: async () => answer };
  };
  fn.calls = calls;
  return fn;
}
const OK = { success: true, action: 'signup', hostname: 'xyntal.com', 'error-codes': [] };

(async () => {
  const file = path.resolve(__dirname, '../supabase/functions/check-signup-captcha/decide.mjs');
  const { decide, signupKind, REJECT_MESSAGE, SITEVERIFY_URL } = await import(pathToFileURL(file).href);

  assert.match(REJECT_MESSAGE, /^captcha_failed: /, 'Ablehnung trägt den festen Marker für die Website');

  // Kein Secret: Schutz aus, alles erlaubt, Cloudflare wird nicht gefragt
  for (const env of [{}, { TURNSTILE_SECRET_KEY: '' }, { TURNSTILE_SECRET_KEY: '   ' }, undefined]) {
    const f = cloudflare(OK);
    assert.equal((await decide(payload({ user_metadata: {} }), env, f)).allow, true, 'ohne Secret erlaubt');
    assert.equal(f.calls.length, 0, 'ohne Secret kein Aufruf bei Cloudflare');
  }

  // Bekannte OAuth-Anbieter: erlaubt, ohne Token und ohne Aufruf
  for (const provider of ['google', 'apple', 'linkedin_oidc', 'discord']) {
    const f = cloudflare(OK);
    const res = await decide(payload({ app_metadata: { provider, providers: [provider] }, user_metadata: {} }), ENV, f);
    assert.deepEqual(res, { allow: true, reason: 'not_self_signup' }, `Anbieter ${provider} erlaubt`);
    assert.equal(f.calls.length, 0);
  }
  // Fehlender, leerer oder unbekannter Anbieter: abgelehnt – auch mit Token, ohne Cloudflare zu fragen
  for (const app_metadata of [{ provider: '' }, {}, undefined, null, { provider: 'sso:abc' }, { provider: 'github' }, { provider: 'Google' },
    { provider: 'anonymous' }, { provider: ['google'] }, { provider: 42 }, { provider: 'toString' }, { providers: ['google'] }]) {
    const f = cloudflare(OK);
    const res = await decide(payload({ app_metadata }), ENV, f);
    assert.deepEqual(res, { allow: false, reason: 'unknown_provider' }, `abgelehnt: ${JSON.stringify(app_metadata)}`);
    assert.equal(f.calls.length, 0);
  }
  // … ohne Secret (Schutz aus) bleibt auch das erlaubt
  assert.equal((await decide(payload({ app_metadata: { provider: 'github' } }), {}, cloudflare(OK))).allow, true);

  // Schon bestätigt (E-Mail/Telefon): erlaubt
  for (const extra of [
    { email_confirmed_at: '2026-11-30T12:00:00Z' },
    { phone_confirmed_at: '2026-11-30T12:00:00Z', app_metadata: { provider: 'phone', providers: ['phone'] } },
    { confirmed_at: '2026-11-30T12:00:00Z' },
  ]) {
    const f = cloudflare(OK);
    const res = await decide(payload({ ...extra, user_metadata: {} }), ENV, f);
    assert.deepEqual(res, { allow: true, reason: 'not_self_signup' }, `erlaubt: ${Object.keys(extra)[0]}`);
    assert.equal(f.calls.length, 0);
  }
  // Bestätigt hilft einem unbekannten Anbieter nicht
  assert.equal((await decide(payload({ email_confirmed_at: '2026-11-30T12:00:00Z', app_metadata: { provider: 'github' } }), ENV, cloudflare(OK))).allow, false);
  // null und leere Zeitstempel zählen nicht als bestätigt
  assert.equal(signupKind(payload({ email_confirmed_at: null, confirmed_at: '', invited_at: null }).user), 'check');
  assert.equal(signupKind(payload({ app_metadata: { provider: 'phone' } }).user), 'check', 'Telefon zählt als Selbst-Registrierung');
  // Einladung: kein Sonderfall (GoTrue ruft den Hook vor invited_at auf); auch mit invited_at wird geprüft
  assert.equal(signupKind(payload({ invited_at: '2026-11-30T12:00:00Z' }).user), 'check');
  assert.deepEqual(await decide(payload({ invited_at: '2026-11-30T12:00:00Z', user_metadata: {} }), ENV, cloudflare(OK)), { allow: false, reason: 'missing_token' });

  // E-Mail ohne (brauchbares) Token: abgelehnt, ohne Cloudflare zu fragen
  for (const [meta, reason] of [
    [{}, 'missing_token'], [undefined, 'missing_token'], [{ turnstile_token: '' }, 'missing_token'],
    [{ turnstile_token: 12345 }, 'missing_token'], [{ turnstile_token: ['x'] }, 'missing_token'],
    [{ turnstile_token: 'x'.repeat(2049) }, 'token_too_long'],
  ]) {
    const f = cloudflare(OK);
    assert.deepEqual(await decide(payload({ user_metadata: meta }), ENV, f), { allow: false, reason });
    assert.equal(f.calls.length, 0);
  }
  assert.equal((await decide({ metadata: {} }, ENV, cloudflare(OK))).allow, false, 'Payload ohne user abgelehnt');
  assert.equal((await decide(null, ENV, cloudflare(OK))).allow, false, 'leerer Payload abgelehnt');

  // Cloudflare success:false
  let res = await decide(payload(), ENV, cloudflare({ success: false, 'error-codes': ['invalid-input-response'] }));
  assert.deepEqual(res, { allow: false, reason: 'siteverify_failed:invalid-input-response' });
  // nur echtes true zählt
  assert.equal((await decide(payload(), ENV, cloudflare({ success: 'true', action: 'signup' }))).allow, false);
  assert.equal((await decide(payload(), ENV, cloudflare(null))).allow, false);

  // Falsche oder fehlende action
  assert.deepEqual(await decide(payload(), ENV, cloudflare({ ...OK, action: 'login' })), { allow: false, reason: 'wrong_action' });
  assert.deepEqual(await decide(payload(), ENV, cloudflare({ success: true })), { allow: false, reason: 'wrong_action' });

  // Netzfehler, Zeitüberschreitung, HTTP-Fehler, kaputtes JSON: abgelehnt (fail closed)
  assert.deepEqual(await decide(payload(), ENV, cloudflare(new TypeError('fetch failed'))), { allow: false, reason: 'siteverify_unreachable' });
  assert.deepEqual(await decide(payload(), ENV, cloudflare(Object.assign(new Error('aborted'), { name: 'AbortError' }))), { allow: false, reason: 'siteverify_unreachable' });
  assert.deepEqual(await decide(payload(), ENV, cloudflare(OK, { status: 503 })), { allow: false, reason: 'siteverify_http_503' });
  const broken = async () => ({ ok: true, status: 200, json: async () => { throw new SyntaxError('kein JSON'); } });
  assert.deepEqual(await decide(payload(), ENV, broken), { allow: false, reason: 'siteverify_unreachable' });

  // Erfolg: erlaubt; der Aufruf geht form-encoded mit Secret, Token und IP an Cloudflare
  const good = cloudflare(OK);
  assert.deepEqual(await decide(payload(), ENV, good), { allow: true, reason: 'verified' });
  assert.equal(good.calls.length, 1);
  const call = good.calls[0];
  assert.equal(call.url, SITEVERIFY_URL);
  assert.equal(call.url, 'https://challenges.cloudflare.com/turnstile/v0/siteverify');
  assert.equal(call.init.method, 'POST');
  assert.equal(call.init.headers['content-type'], 'application/x-www-form-urlencoded');
  assert.equal(typeof call.init.body, 'string');
  assert.ok(call.init.signal instanceof AbortSignal, 'Aufruf hat ein Zeitlimit');
  // kein idempotency_key: ein Token darf nie für mehrere Konten gelten
  assert.deepEqual(Object.fromEntries(call.form), { secret: SECRET, response: TOKEN, remoteip: '203.0.113.7' });
  // ohne IP fehlt remoteip
  const bare = cloudflare(OK);
  await decide({ user: payload().user }, ENV, bare);
  assert.deepEqual(Object.fromEntries(bare.calls[0].form), { secret: SECRET, response: TOKEN });

  // Die Begründung fürs Log enthält weder Token noch Secret
  for (const answer of [OK, { success: false, 'error-codes': ['timeout-or-duplicate'] }, new Error('x')]) {
    const { reason } = await decide(payload(), ENV, cloudflare(answer));
    assert.ok(!reason.includes(TOKEN) && !reason.includes(SECRET), reason);
  }

  // Hostname-Liste: leer = nicht prüfen, sonst muss der Hostname passen
  const hosts = { ...ENV, TURNSTILE_HOSTNAMES: 'xyntal.com, www.xyntal.com ,' };
  assert.equal((await decide(payload(), hosts, cloudflare(OK))).allow, true);
  assert.equal((await decide(payload(), hosts, cloudflare({ ...OK, hostname: 'WWW.Xyntal.com' }))).allow, true);
  assert.deepEqual(await decide(payload(), hosts, cloudflare({ ...OK, hostname: 'evil.example' })), { allow: false, reason: 'wrong_hostname' });
  assert.deepEqual(await decide(payload(), hosts, cloudflare({ success: true, action: 'signup' })), { allow: false, reason: 'wrong_hostname' });
  assert.equal((await decide(payload(), ENV, cloudflare({ ...OK, hostname: 'evil.example' }))).allow, true, 'ohne Liste keine Hostname-Prüfung');

  console.log('ok – signup-captcha: Selbst-Registrierung wird geprüft, bekannte OAuth-Anbieter gehen durch, alles andere und Fehler lehnen ab');
})().catch((e) => { console.error(e); process.exit(1); });
