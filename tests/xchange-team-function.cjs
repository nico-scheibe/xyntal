// Edge Function xchange-team-apply (supabase/functions/xchange-team-apply/handler.mjs):
// nimmt eine Bewerbung fürs Xchange-Team nur mit gültigem Nutzer-Token (geprüft über GET /auth/v1/user) und gültigem
// Turnstile-Token an und ruft dann apply_for_xchange_team mit dem Dienstschlüssel auf.
// Ohne Netz: fetch (Auth-Server, Cloudflare und Datenbank) ist nachgebaut.
// Start: node tests/xchange-team-function.cjs
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const SECRET = 'test-secret', SERVICE = 'test-service-key', TOKEN = 'test-token';
// Access-Token der Sitzung (Form eines JWT; geprüft wird es nur über den nachgebauten Auth-Server)
const USER_JWT = 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ1c2VyIn0.c2lnbmF0dXI', USER_ID = '11111111-2222-4333-8444-555555555555';
const AUTH_OK = { id: USER_ID, email: 'lena@example.invalid', identities: [] };
const ENV = { TURNSTILE_SECRET_KEY: SECRET, TURNSTILE_HOSTNAMES: '', SUPABASE_URL: 'http://gateway:8000/', SUPABASE_SERVICE_ROLE_KEY: SERVICE };
const URL_FN = 'https://db.xyntal.de/functions/v1/xchange-team-apply';
const GOOD = { p_role: 'creator', p_name: 'Lena', p_age_group: '18-24', p_hours: '3-5',
  p_motivation: 'x'.repeat(80), p_role_answer: 'Ein Video.', p_experience: '', p_link: '', p_consent: true, p_lang: 'de', p_website: '', turnstile_token: TOKEN };
const CF_OK = { success: true, action: 'xchange_team', hostname: 'xyntal.com', 'error-codes': [] };

// fetch-Ersatz: beantwortet den Auth-Server (/auth/v1/user), Cloudflare (siteverify) und die Datenbank (rpc)
// und merkt sich die Aufrufe. Der Auth-Server kennt nur USER_JWT (sonst 401), solange auth nicht vorgegeben ist.
function backend({ cf = CF_OK, cfStatus = 200, db = null, dbStatus = 204, auth, authStatus } = {}) {
  const calls = [];
  const fn = async (url, init) => {
    const u = String(url);
    const kind = u.includes('challenges.cloudflare.com') ? 'cf' : u.includes('/auth/v1/user') ? 'auth' : 'db';
    calls.push({ url: u, init, kind, isCf: kind === 'cf', form: kind === 'cf' ? new URLSearchParams(init.body) : null, json: kind === 'db' ? JSON.parse(init.body) : null });
    let answer, status;
    if (kind === 'cf') { answer = cf; status = cfStatus; }
    else if (kind === 'db') { answer = db; status = dbStatus; }
    else {
      const known = init.headers.authorization === 'Bearer ' + USER_JWT;
      answer = auth !== undefined ? auth : known ? AUTH_OK : { code: 401, msg: 'invalid JWT' };
      status = authStatus !== undefined ? authStatus : known ? 200 : 401;
    }
    if (answer instanceof Error) throw answer;
    return { ok: status >= 200 && status < 300, status, json: async () => { if (answer === null) throw new Error('leer'); return answer; } };
  };
  fn.calls = calls;
  fn.cf = () => calls.filter((c) => c.kind === 'cf');
  fn.db = () => calls.filter((c) => c.kind === 'db');
  fn.auth = () => calls.filter((c) => c.kind === 'auth');
  return fn;
}
const post = (body, headers = {}) => new Request(URL_FN, {
  method: 'POST',
  headers: { 'content-type': 'application/json', origin: 'https://xyntal.com', authorization: 'Bearer ' + USER_JWT, ...headers },
  body: typeof body === 'string' ? body : JSON.stringify(body),
});

(async () => {
  const file = path.resolve(__dirname, '../supabase/functions/xchange-team-apply/handler.mjs');
  const { handle, pickArgs, SITEVERIFY_URL, ALLOWED_ORIGINS, MAX_BODY_BYTES, EXPECTED_ACTION } = await import(pathToFileURL(file).href);
  const run = async (request, env = ENV, fetchFn = backend()) => {
    const logs = [];
    const res = await handle(request, env, fetchFn, (reason) => logs.push(reason));
    const text = await res.text();
    return { res, status: res.status, body: text ? JSON.parse(text) : null, fetchFn, logs };
  };

  // --- Erfolg: Token geprüft, dann genau die bekannten Felder mit dem Dienstschlüssel an die Datenbank ---
  let r = await run(post({ ...GOOD, extra: 'weg', p_status: 'angenommen', p_user_id: '99999999-9999-4999-8999-999999999999', p_email: 'x@y.z', p_discord: 'fremd' }, { 'x-forwarded-for': '203.0.113.7, 10.0.0.1' }));
  assert.equal(r.status, 200); assert.deepEqual(r.body, { ok: true });
  assert.equal(r.res.headers.get('access-control-allow-origin'), 'https://xyntal.com');
  assert.equal(r.fetchFn.calls.length, 3, 'erst das Konto, dann Cloudflare, dann die Datenbank');
  const [au, cf, db] = r.fetchFn.calls;
  assert.equal(au.kind, 'auth'); assert.equal(au.url, 'http://gateway:8000/auth/v1/user'); assert.equal(au.init.method, 'GET');
  assert.equal(au.init.headers.apikey, SERVICE); assert.equal(au.init.headers.authorization, 'Bearer ' + USER_JWT);
  assert.equal(cf.url, SITEVERIFY_URL); assert.equal(cf.form.get('secret'), SECRET); assert.equal(cf.form.get('response'), TOKEN);
  assert.equal(cf.form.has('remoteip'), false, 'keine Adresse aus fälschbaren Kopfzeilen an Cloudflare');
  assert.equal(cf.form.has('idempotency_key'), false, 'ein Token gilt genau einmal');
  assert.equal(db.url, 'http://gateway:8000/rest/v1/rpc/apply_for_xchange_team');
  assert.equal(db.init.headers.apikey, SERVICE); assert.equal(db.init.headers.authorization, 'Bearer ' + SERVICE);
  const { turnstile_token, ...args } = GOOD;
  assert.deepEqual(db.json, { ...args, p_user_id: USER_ID }, 'nur die Parameter der Funktion, p_user_id aus dem Auth-Server, kein p_email/p_discord, keine fremden Felder');
  assert.equal(EXPECTED_ACTION, 'xchange_team');
  r = await run(post(GOOD, { 'x-real-ip': '2001:db8::1' })); assert.equal(r.fetchFn.cf()[0].form.has('remoteip'), false);
  console.log('PASS: gültiges Konto und Token -> Datenbankfunktion mit Dienstschlüssel, nur bekannte Felder');

  // --- Anmeldung: fehlend oder ungültig -> 401 XCHANGE_TEAM_LOGIN, weder Cloudflare noch Datenbank ---
  const noAuth = (headers) => new Request(URL_FN, { method: 'POST', headers: { 'content-type': 'application/json', origin: 'https://xyntal.com', ...headers }, body: JSON.stringify(GOOD) });
  for (const headers of [{}, { authorization: '' }, { authorization: 'Bearer' }, { authorization: 'Basic ' + USER_JWT }, { authorization: 'Bearer kein-jwt' },
    { authorization: 'Bearer ' + 'a'.repeat(5000) + '.' + 'b'.repeat(5000) + '.c' }]) {
    r = await run(noAuth(headers));
    assert.equal(r.status, 401, JSON.stringify(headers).slice(0, 40)); assert.deepEqual(r.body, { message: 'XCHANGE_TEAM_LOGIN' });
    assert.equal(r.fetchFn.cf().length + r.fetchFn.db().length, 0, 'ohne Anmeldung kein Turnstile-Token verbraucht, nichts gespeichert');
  }
  // Ungültiges Token: Der Auth-Server lehnt ab (nicht nur dekodiert)
  r = await run(post(GOOD, { authorization: 'Bearer eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJmYWxzY2gifQ.Zm9v' }));
  assert.equal(r.status, 401); assert.deepEqual(r.body, { message: 'XCHANGE_TEAM_LOGIN' }); assert.equal(r.fetchFn.auth().length, 1);
  assert.equal(r.fetchFn.cf().length + r.fetchFn.db().length, 0); assert.deepEqual(r.logs, ['user_rejected_401']);
  // Der anon-Schlüssel als Bearer (so schickte es die alte Website) gilt nicht als Konto
  r = await run(post(GOOD, { authorization: 'Bearer eyJhbGciOiJIUzI1NiJ9.eyJyb2xlIjoiYW5vbiJ9.YW5vbg' }), ENV, backend({ authStatus: 403, auth: { msg: 'missing sub claim' } }));
  assert.equal(r.status, 401); assert.equal(r.fetchFn.db().length, 0);
  // Der Dienstschlüssel selbst ist kein Konto (wird gar nicht erst gefragt)
  r = await run(post(GOOD, { authorization: 'Bearer a.b.c' }), { ...ENV, SUPABASE_SERVICE_ROLE_KEY: 'a.b.c' });
  assert.equal(r.status, 401); assert.equal(r.fetchFn.calls.length, 0);
  // Antwort ohne gültige Kennung oder anonymes Konto: abgelehnt
  for (const auth of [{}, { id: 'keine-uuid' }, { id: 5 }, { id: USER_ID, is_anonymous: true }]) {
    r = await run(post(GOOD), ENV, backend({ auth, authStatus: 200 }));
    assert.equal(r.status, 401, JSON.stringify(auth)); assert.equal(r.fetchFn.db().length, 0);
  }
  // Auth-Server nicht erreichbar oder Fehler: 502, nichts gespeichert (fail-closed)
  for (const fetchFn of [backend({ auth: new Error('netz') }), backend({ authStatus: 500, auth: {} })]) {
    r = await run(post(GOOD), ENV, fetchFn);
    assert.equal(r.status, 502); assert.deepEqual(r.body, { message: 'XCHANGE_TEAM_SERVER' }); assert.equal(r.fetchFn.cf().length + r.fetchFn.db().length, 0);
  }
  // Gültig: Die Kennung aus der Antwort geht an die Datenbank (klein geschrieben)
  r = await run(post(GOOD), ENV, backend({ auth: { id: USER_ID.toUpperCase() }, authStatus: 200 }));
  assert.equal(r.status, 200); assert.equal(r.fetchFn.db()[0].json.p_user_id, USER_ID);
  console.log('PASS: ohne oder mit ungültigem Nutzer-Token 401 XCHANGE_TEAM_LOGIN, gültiges Token -> p_user_id aus /auth/v1/user');

  // --- fail-closed: ohne Schlüssel wird nichts durchgelassen ---
  for (const secret of ['', '   ', undefined]) {
    r = await run(post(GOOD), { ...ENV, TURNSTILE_SECRET_KEY: secret });
    assert.equal(r.status, 503); assert.deepEqual(r.body, { message: 'captcha_not_configured' });
    assert.equal(r.fetchFn.calls.length, 0, 'ohne Schlüssel kein Aufruf, auch nicht an die Datenbank');
  }
  for (const missing of ['SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY']) {
    r = await run(post(GOOD), { ...ENV, [missing]: '' });
    assert.equal(r.status, 503); assert.deepEqual(r.body, { message: 'not_configured' }); assert.equal(r.fetchFn.calls.length, 0);
  }
  console.log('PASS: ohne TURNSTILE_SECRET_KEY oder Datenbank-Zugang 503, nichts wird gespeichert');

  // --- Token fehlt oder wird abgelehnt: 403 XCHANGE_TEAM_CAPTCHA, Datenbank wird nicht aufgerufen ---
  for (const token of [undefined, '', 5, null, 'x'.repeat(2049)]) {
    r = await run(post({ ...GOOD, turnstile_token: token }));
    assert.equal(r.status, 403); assert.deepEqual(r.body, { message: 'XCHANGE_TEAM_CAPTCHA' }); assert.equal(r.fetchFn.cf().length + r.fetchFn.db().length, 0);
  }
  const rejected = [
    [{ success: false, 'error-codes': ['invalid-input-response'] }, 'siteverify_failed:invalid-input-response'],
    [{ success: false, 'error-codes': ['timeout-or-duplicate'] }, 'siteverify_failed:timeout-or-duplicate'],
    [{ ...CF_OK, action: 'signup' }, 'wrong_action'],
    [{ ...CF_OK, action: undefined }, 'wrong_action'],
    [{ success: 'true', action: 'xchange_team' }, 'siteverify_failed'],
  ];
  for (const [answer, reason] of rejected) {
    r = await run(post(GOOD), ENV, backend({ cf: answer }));
    assert.equal(r.status, 403, reason); assert.deepEqual(r.body, { message: 'XCHANGE_TEAM_CAPTCHA' });
    assert.equal(r.fetchFn.db().length, 0, reason + ': keine Bewerbung gespeichert'); assert.deepEqual(r.logs, [reason]);
  }
  // Hostname: nur geprüft, wenn TURNSTILE_HOSTNAMES gesetzt ist
  const HOSTS = { ...ENV, TURNSTILE_HOSTNAMES: 'xyntal.com, www.xyntal.com' };
  r = await run(post(GOOD), HOSTS, backend({ cf: { ...CF_OK, hostname: 'evil.example' } }));
  assert.equal(r.status, 403); assert.deepEqual(r.logs, ['wrong_hostname']); assert.equal(r.fetchFn.db().length, 0);
  r = await run(post(GOOD), HOSTS, backend({ cf: { ...CF_OK, hostname: 'WWW.xyntal.com' } })); assert.equal(r.status, 200);
  // Cloudflare nicht erreichbar: 503, ebenfalls nichts gespeichert
  for (const fetchFn of [backend({ cf: new Error('netz') }), backend({ cfStatus: 500 })]) {
    r = await run(post(GOOD), ENV, fetchFn);
    assert.equal(r.status, 503); assert.deepEqual(r.body, { message: 'captcha_unavailable' }); assert.equal(r.fetchFn.db().length, 0);
  }
  console.log('PASS: fehlendes, ungültiges oder fremdes Token -> 403, Cloudflare-Ausfall -> 503, nie ein Datenbankaufruf');

  // --- Anfrage: Methode, Größe, JSON, Typen ---
  r = await run(new Request(URL_FN, { method: 'GET', headers: { origin: 'https://xyntal.com' } })); assert.equal(r.status, 405);
  r = await run(post('{"p_name":"' + 'x'.repeat(MAX_BODY_BYTES) + '"}'));
  assert.equal(r.status, 413); assert.equal(r.fetchFn.calls.length, 0);
  // Größe gilt auch ohne (oder mit falscher) Längenangabe: Body als Strom
  const stream = new ReadableStream({ start(c) { c.enqueue(new TextEncoder().encode('{"p_name":"' + 'x'.repeat(MAX_BODY_BYTES) + '"}')); c.close(); } });
  r = await run(new Request(URL_FN, { method: 'POST', headers: { origin: 'https://xyntal.com' }, body: stream, duplex: 'half' }));
  assert.equal(r.status, 413);
  for (const bad of ['', 'kein json', '[]', '"text"', 'null', '5']) {
    r = await run(post(bad)); assert.equal(r.status, 400, bad); assert.deepEqual(r.body, { message: 'XCHANGE_TEAM_BAD_REQUEST' }); assert.equal(r.fetchFn.calls.length, 0);
  }
  for (const [field, value] of [['p_name', 5], ['p_role', { a: 1 }], ['p_motivation', ['x']], ['p_consent', 'true'], ['p_consent', 1], ['p_website', true]]) {
    r = await run(post({ ...GOOD, [field]: value }));
    assert.equal(r.status, 400, field); assert.equal(r.body.message, 'XCHANGE_TEAM_INVALID:' + field.slice(2));
    assert.equal(r.fetchFn.calls.length, 0, 'falscher Typ: weder Auth-Server noch Cloudflare noch Datenbank');
  }
  // Fehlende Felder werden leer weitergereicht; die Datenbankfunktion meldet dann selbst, was fehlt
  assert.deepEqual(pickArgs({}).args, { p_role: '', p_name: '', p_age_group: '', p_hours: '', p_motivation: '',
    p_role_answer: '', p_experience: '', p_link: '', p_lang: '', p_website: '', p_consent: false });
  console.log('PASS: nur POST, höchstens 16 KB, nur JSON-Objekte, Typen geprüft');

  // --- Antworten der Datenbankfunktion: bekannte Meldungen unverändert, alles andere ohne Details ---
  r = await run(post(GOOD), ENV, backend({ dbStatus: 400, db: { code: '22023', message: 'XCHANGE_TEAM_INVALID:age_group', details: 'intern', hint: 'intern' } }));
  assert.equal(r.status, 400); assert.deepEqual(r.body, { code: '22023', message: 'XCHANGE_TEAM_INVALID:age_group' });
  r = await run(post(GOOD), ENV, backend({ dbStatus: 500, db: { code: '53400', message: 'XCHANGE_TEAM_RATE' } }));
  assert.equal(r.status, 429); assert.deepEqual(r.body, { code: '53400', message: 'XCHANGE_TEAM_RATE' });
  r = await run(post(GOOD), ENV, backend({ dbStatus: 400, db: { code: '22023', message: 'XCHANGE_TEAM_NO_DISCORD', details: 'intern' } }));
  assert.equal(r.status, 409); assert.deepEqual(r.body, { code: '22023', message: 'XCHANGE_TEAM_NO_DISCORD' });
  r = await run(post(GOOD), ENV, backend({ dbStatus: 400, db: { code: '22023', message: 'XCHANGE_TEAM_EMAIL_UNCONFIRMED' } }));
  assert.equal(r.status, 403); assert.deepEqual(r.body, { code: '22023', message: 'XCHANGE_TEAM_EMAIL_UNCONFIRMED' });
  r = await run(post(GOOD), ENV, backend({ dbStatus: 403, db: { code: '42501', message: 'XCHANGE_TEAM_LOGIN' } }));
  assert.equal(r.status, 401); assert.deepEqual(r.body, { message: 'XCHANGE_TEAM_LOGIN' });
  r = await run(post(GOOD), ENV, backend({ dbStatus: 400, db: { code: '22023', message: 'XCHANGE_TEAM_INVALID:account' } }));
  assert.equal(r.status, 400); assert.deepEqual(r.body, { code: '22023', message: 'XCHANGE_TEAM_INVALID:account' });
  r = await run(post(GOOD), ENV, backend({ dbStatus: 403, db: { code: '42501', message: 'permission denied for function apply_for_xchange_team', details: 'role service_role' } }));
  assert.equal(r.status, 502); assert.deepEqual(r.body, { message: 'XCHANGE_TEAM_SERVER' }, 'keine internen Details');
  assert.deepEqual(r.logs, ['database_error_403_42501']);
  r = await run(post(GOOD), ENV, backend({ dbStatus: 400, db: { code: '22023', message: 'XCHANGE_TEAM_INVALID:age_group; drop table' } }));
  assert.deepEqual(r.body, { message: 'XCHANGE_TEAM_SERVER' });
  r = await run(post(GOOD), ENV, backend({ dbStatus: 404, db: { code: 'PGRST202', message: 'Could not find the function public.apply_for_xchange_team in the schema cache' } }));
  assert.equal(r.status, 503); assert.deepEqual(r.body, { message: 'not_configured' });
  r = await run(post(GOOD), ENV, backend({ dbStatus: 502, db: null })); assert.equal(r.status, 502); assert.deepEqual(r.body, { message: 'XCHANGE_TEAM_SERVER' });
  r = await run(post(GOOD), ENV, backend({ db: new Error('netz') })); assert.equal(r.status, 502); assert.deepEqual(r.logs, ['database_unreachable']);
  // Im Log steht nie etwas aus der Bewerbung, kein Token und kein Schlüssel
  for (const text of r.logs.concat(JSON.stringify(r.body))) for (const secret of [TOKEN, SECRET, SERVICE, USER_JWT, GOOD.p_motivation]) assert.ok(!text.includes(secret));
  console.log('PASS: XCHANGE_TEAM_INVALID/RATE/LOGIN/NO_DISCORD/EMAIL_UNCONFIRMED unverändert, andere Datenbankfehler ohne interne Details');

  // --- CORS ---
  assert.deepEqual(ALLOWED_ORIGINS, ['https://xyntal.com', 'https://www.xyntal.com', 'https://xyntal.de', 'https://www.xyntal.de', 'http://localhost:4173']);
  for (const origin of ALLOWED_ORIGINS) {
    r = await run(new Request(URL_FN, { method: 'OPTIONS', headers: { origin, 'access-control-request-method': 'POST' } }));
    assert.equal(r.status, 204); assert.equal(r.res.headers.get('access-control-allow-origin'), origin);
    assert.match(r.res.headers.get('access-control-allow-headers'), /authorization, apikey, content-type/);
    assert.equal(r.res.headers.get('access-control-allow-methods'), 'POST, OPTIONS'); assert.equal(r.res.headers.get('vary'), 'Origin');
    assert.equal(r.fetchFn.calls.length, 0);
  }
  for (const origin of ['https://evil.example', 'https://xyntal.com.evil.example', 'http://xyntal.com', 'null', 'http://localhost:3000']) {
    for (const method of ['OPTIONS', 'POST']) {
      r = await run(new Request(URL_FN, { method, headers: { origin, 'content-type': 'application/json' }, body: method === 'POST' ? JSON.stringify(GOOD) : undefined }));
      assert.equal(r.status, 403, origin); assert.equal(r.res.headers.get('access-control-allow-origin'), null, 'nie * und nie die fremde Adresse');
      assert.equal(r.fetchFn.calls.length, 0);
    }
  }
  // Ohne Origin (kein Browser): kein CORS-Header, es entscheiden allein Anmeldung und Token
  r = await run(new Request(URL_FN, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(GOOD) }));
  assert.equal(r.status, 401); assert.equal(r.res.headers.get('access-control-allow-origin'), null);
  r = await run(new Request(URL_FN, { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + USER_JWT }, body: JSON.stringify({ ...GOOD, turnstile_token: '' }) }));
  assert.equal(r.status, 403); assert.equal(r.res.headers.get('access-control-allow-origin'), null);
  // Auch Fehlerantworten tragen den CORS-Header, sonst sieht die Website nur „keine Verbindung“
  r = await run(post({ ...GOOD, turnstile_token: '' })); assert.equal(r.res.headers.get('access-control-allow-origin'), 'https://xyntal.com');
  r = await run(post(GOOD), { ...ENV, TURNSTILE_SECRET_KEY: '' }); assert.equal(r.res.headers.get('access-control-allow-origin'), 'https://xyntal.com');
  console.log('PASS: CORS nur für xyntal.com/.de (und localhost:4173), fremde Seiten 403');
})().catch((err) => { console.error(err); process.exit(1); });
