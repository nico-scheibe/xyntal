// Abschnitt „Karte“ (map) der Profilseite: Platzhalter mit Ort, „Karte anzeigen“ lädt erst nach Klick Token und MapKit JS
// (Apple), scheitert das, bleibt nur der Link „In Apple Karten öffnen“. Im Website-Editor nur lesbar; beim Speichern bleibt
// der Abschnitt unverändert, Verschieben und Löschen gehen. Dazu: CSP in hosting/daki/server.cjs erlaubt die Apple-Hosts
// nur auf der Profilseite (xyntal.com/name und eigene Domain), nicht auf anderen Seiten.
// Start: node tests/profil-karte.cjs   (Server: python3 server.py auf Port 4173, oder PORT=… setzen)
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const http = require('node:http');
const { chromium } = require('playwright');
const base = `http://localhost:${process.env.PORT || 4173}`;
const UID = '00000000-0000-0000-0000-000000000001';
const card = { handle: 'nico', name: 'Nico Beispiel', role: 'Entwicklung', level: 'Profi', skills: ['Qt'], pitch: 'Ich baue Dinge', user_id: UID, links: [], design: {},
  views: 12, is_premium: false, member_since: '2026-12', profile: { headline: '', about: 'Über mich', offer: '', seek: '' } };
const city = { id: 'karte001', type: 'map', variant: 'wide', hidden: false, bg: 'none', pad: 'm', align: 'left', anim: 'none', name: '',
  props: { title: 'Wo du mich findest', place: { label: 'Hamburg, Deutschland', lat: 53.5511, lng: 9.9937, city: 'Hamburg', country: 'Deutschland' }, precision: 'city' } };
const exact = { id: 'karte002', type: 'map', variant: 'wide', props: { title: '', precision: 'exact',
  place: { label: 'Büro <img src=x onerror=alert(1)> "Ecke"', lat: 50.9375, lng: 6.9603, city: 'Köln', country: 'Deutschland' } } };
const page = { v: 2, theme: { preset: 'xyntal' }, sections: [
  { id: 'text0001', type: 'text', props: { title: 'Über mich', text: 'Ich baue Dinge.' } },
  city, exact,
  { id: 'karte003', type: 'map', props: { title: 'Kaputt', place: { label: 'Nirgendwo', lat: 123, lng: 9 } } },
  { id: 'karte004', type: 'map', props: { title: 'Text statt Zahl', place: { label: 'X', lat: '53', lng: '9' } } },
  { id: 'karte005', type: 'map', props: { title: 'Ohne Ort', place: null } },
] };
const stub = `window.supabase = { createClient: () => ({
  auth: { getSession: async () => ({ data: { session: { user: { id: '${UID}' } } } }), onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }) },
  from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { is_premium: false } }) }) }) }),
  rpc: async (name, args) => {
    const r = await fetch('/__rpc/' + name, { method: 'POST', body: JSON.stringify(args || {}) });
    const j = await r.json();
    return r.ok ? { data: j, error: null } : { data: null, error: j, status: r.status };
  },
  storage: { from: () => ({ upload: async () => ({ error: null }) }) },
}) };`;
// Nachgebautes MapKit JS: merkt sich Aufrufe in window.__mk
const fakeMapkit = `window.__mk = { maps: [], marks: [], wheel: 0 };
window.mapkit = {
  init(o) { window.__mk.init = o; o.authorizationCallback((t) => { window.__mk.token = t; }); },
  addEventListener(n) { window.__mk.listen = n; },
  FeatureVisibility: { Hidden: 'hidden' },
  Coordinate: function (a, b) { this.latitude = a; this.longitude = b; },
  CoordinateSpan: function (a, b) { this.latitudeDelta = a; this.longitudeDelta = b; },
  CoordinateRegion: function (c, s) { this.center = c; this.span = s; },
  MarkerAnnotation: function (c, o) { window.__mk.marks.push({ c, o }); },
  Map: function (el, o) { window.__mk.maps.push(o); el.addEventListener('wheel', () => { window.__mk.wheel++; }); this.addAnnotation = () => {}; },
};
window.mapkit.Map.ColorSchemes = { Dark: 'dark', Light: 'light' };`;

(async () => {
  // ---- CSP: Apple-Hosts nur auf der Profilseite, nicht mehr als nötig (echter Server wie tests/custom-domain.cjs) ----
  {
    const source = fs.readFileSync(path.resolve(__dirname, '../hosting/daki/server.cjs'), 'utf8');
    const serving = source.slice(source.indexOf('const types =')).replace(/\.listen\(Number\([^\n]*?'0\.0\.0\.0'[^\n]*?\);/, ".listen(0, '127.0.0.1');");
    let server;
    const fetch = async () => ({ ok: true, json: async () => 'anna' });
    vm.runInNewContext(serving, { require, Buffer, AbortSignal, console, process, URL, fetch, escapeHtml: (v) => String(v),
      http: { createServer: (fn) => (server = http.createServer(fn)) }, fs, path, root: path.resolve(__dirname, '../public'),
      supabaseConfig: () => ({ url: 'https://db.example', key: 'anon' }), commit: 'test', updating: false, update() {}, setInterval() {},
      mediaHandler: () => false, profileMeta: async (h) => ({ name: 'Anna', title: 'Anna · xyntal.com/' + h, description: 'Hallo' }),
      withProfileMeta: (h) => h, cardSitemapXml: async () => null });
    if (!server.listening) await new Promise((r) => server.once('listening', r));
    const csp = (host, url) => new Promise((resolve, reject) => {
      http.request({ host: '127.0.0.1', port: server.address().port, path: url, headers: { host } }, (res) => {
        res.resume(); res.on('end', () => resolve({ status: res.statusCode, csp: String(res.headers['content-security-policy'] || '') }));
      }).on('error', reject).end();
    });
    const dirOf = (c) => (n) => (c.split(';').map((d) => d.trim()).find((d) => d.startsWith(`${n} `)) || '').split(/\s+/).slice(1);
    try {
      for (const [host, url] of [['xyntal.com', '/nico'], ['xyntal.com', '/nico/'], ['anna.de', '/']]) {
        const r = await csp(host, url);
        assert.equal(r.status, 200, `${host}${url}`);
        const dir = dirOf(r.csp);
        assert.ok(dir('script-src').includes('https://cdn.apple-mapkit.com'), `${host}${url}: MapKit JS erlaubt`);
        assert.ok(!dir('script-src').includes('https://*.apple-mapkit.com'), 'Skripte nur vom CDN');
        for (const d of ['connect-src', 'img-src']) for (const h of ['https://*.apple-mapkit.com', 'https://*.ls.apple.com']) assert.ok(dir(d).includes(h), `${d} ${h}`);
        assert.ok(dir('connect-src').includes('https://api.xyntal.de'), 'Token von der API');
        assert.deepEqual(dir('worker-src'), ["'self'", 'blob:']);
        assert.ok(dir('script-src').includes('https://challenges.cloudflare.com') && dir('frame-src').includes('https://open.spotify.com'), 'Rest der CSP bleibt');
      }
      // Andere Seiten und Dateien: keine Apple-Hosts, kein worker-src
      for (const url of ['/', '/profil', '/nachrichten', '/u.js', '/u.html']) {
        const r = await csp('xyntal.com', url);
        assert.ok(r.csp.includes("default-src 'self'"), `${url}: CSP gesetzt`);
        assert.doesNotMatch(r.csp, /apple|worker-src/, `${url}: keine Apple-Hosts`);
      }
    } finally { server.close(); }
  }

  const browser = await chromium.launch();
  const errors = [];
  async function open({ owner = false, hash = '', token = 'ok', lang = 'de' } = {}) {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: 'de-DE' });
    await ctx.addInitScript((l) => { try { localStorage.setItem('xyntal-lang', l); } catch { /* */ } }, lang);
    const pg = await ctx.newPage();
    pg.on('pageerror', (e) => errors.push(e.message));
    pg.on('dialog', (d) => { errors.push(`dialog ${d.message()}`); d.dismiss(); });
    const state = { saved: page, token: 0, script: 0 };
    if (owner) {
      await pg.addInitScript(([uid]) => { try { localStorage.setItem('sb-db-auth-token', JSON.stringify({ access_token: 'x', expires_at: 9999999999, user: { id: uid } })); } catch { /* */ } }, [UID]);
      await pg.route('**/vendor/supabase.js*', (r) => r.fulfill({ contentType: 'text/javascript', body: stub }));
    }
    await pg.route('**/rest/v1/rpc/**', (r) => r.fulfill({ contentType: 'application/json', body: 'null' }));
    await pg.route('**/rest/v1/rpc/get_public_card', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ ...card, page: state.saved }) }));
    await pg.route('**/__rpc/*', async (r) => {
      const name = new URL(r.request().url()).pathname.split('/').pop(), args = JSON.parse(r.request().postData() || '{}');
      let body = null;
      if (name === 'get_my_page_state') body = { page: state.saved, draft: null, views: 12, versions: 1 };
      else if (name === 'get_my_profile') body = [{ is_premium: false, is_admin: false }];
      else if (name === 'save_my_page') { state.saved = args.p_page; body = state.saved; }
      else if (name === 'save_my_page_draft') body = true;
      await r.fulfill({ contentType: 'application/json', body: JSON.stringify(body) });
    });
    await pg.route(/\/maps\/web-token$/, (r) => {
      state.token++;
      // Hülle des App-Servers wie ok() in server/src/http.ts: { data, error: null }
      if (token === 'ok') r.fulfill({ contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify({ data: { token: 'jwt.test' }, error: null }) });
      else if (token === 'empty') r.fulfill({ contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: '{"data":{},"error":null}' });
      else if (token === 'flat') r.fulfill({ contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify({ token: 'jwt.test' }) });
      else r.fulfill({ status: 503, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: '{"error":"maps_disabled"}' });
    });
    await pg.route('https://cdn.apple-mapkit.com/**', (r) => { state.script++; return state.scriptFail ? r.abort() : r.fulfill({ contentType: 'text/javascript', body: fakeMapkit }); });
    await pg.goto(`${base}/nico${hash}`);
    return { ctx, pg, state };
  }

  // ---- 1. Besucher: Platzhalter, nichts von Apple vor dem Klick, ungültige Orte fehlen ----
  {
    const { ctx, pg, state } = await open();
    await pg.waitForSelector('.xp-s-map .xp-map');
    assert.equal(await pg.locator('.xp-s-map').count(), 2, 'nur die zwei gültigen Karten (kaputte Zahlen und ohne Ort: nichts)');
    assert.equal(await pg.locator('text=Kaputt').count(), 0);
    const first = pg.locator('.xp-s-map').first();
    assert.equal(await first.locator('.xp-h2').innerText(), 'Wo du mich findest');
    assert.equal(await first.locator('.xp-map-name').innerText(), 'Hamburg, Deutschland');
    assert.equal(await first.locator('.xp-map-show').innerText(), 'Karte anzeigen');
    assert.match(await first.locator('.xp-map-note').innerText(), /Dabei wird die Karte von Apple geladen\./);
    const link = await first.locator('a.xp-map-link').evaluate((a) => ({ href: a.href, rel: a.rel, target: a.target, text: a.textContent }));
    assert.equal(link.href, 'https://maps.apple.com/?ll=53.5511,9.9937&q=Hamburg%2C%20Deutschland');
    assert.match(link.rel, /noopener/);
    assert.equal(link.target, '_blank');
    assert.match(link.text, /In Apple Karten öffnen/);
    // Ortsname maskiert, im Link kodiert
    const second = pg.locator('.xp-s-map').nth(1);
    assert.equal(await second.locator('img').count(), 0, 'kein HTML aus dem Ortsnamen');
    assert.equal(await second.locator('.xp-map-name').innerText(), 'Büro <img src=x onerror=alert(1)> "Ecke"');
    assert.match(await second.locator('a.xp-map-link').getAttribute('href'), /^https:\/\/maps\.apple\.com\/\?ll=50\.9375,6\.9603&q=B%C3%BCro%20%3Cimg/);
    assert.equal(state.token + state.script, 0, 'vor dem Klick nichts geladen');

    // Klick: Token, dann MapKit, eine Karte mit Marker; Stadt weit, Adresse nah; Mausrad erreicht die Karte nicht
    await first.locator('.xp-map-show').click();
    await pg.waitForSelector('.xp-s-map .xp-map.is-live .xp-map-view');
    const mk = await pg.evaluate(() => ({ token: window.__mk.token, maps: window.__mk.maps.map((m) => ({ span: m.region.span.latitudeDelta, c: m.region.center, scheme: m.colorScheme, rot: m.isRotationEnabled, scroll: m.isScrollEnabled })), marks: window.__mk.marks.map((m) => m.o.title) }));
    assert.equal(mk.token, 'jwt.test');
    assert.deepEqual(mk.marks, ['Hamburg, Deutschland']);
    assert.deepEqual(mk.maps[0].c, { latitude: 53.5511, longitude: 9.9937 });
    assert.equal(mk.maps[0].scroll, true);
    await second.locator('.xp-map-show').click();
    await pg.waitForFunction(() => window.__mk.maps.length === 2);
    const spans = await pg.evaluate(() => window.__mk.maps.map((m) => m.region.span.latitudeDelta));
    assert.ok(spans[0] > spans[1] * 10, `Stadt weiter als Adresse: ${spans}`);
    assert.equal(state.script, 1, 'MapKit nur einmal geladen');
    assert.equal(state.token, 1, 'Token nur einmal geholt');
    await first.locator('.xp-map-view').hover();
    await pg.mouse.wheel(0, 200);
    await pg.waitForTimeout(100);
    assert.equal(await pg.evaluate(() => window.__mk.wheel), 0, 'Mausrad zoomt die Karte nicht');
    assert.ok(await pg.evaluate(() => scrollY > 0), 'Mausrad scrollt die Seite');
    await ctx.close();
  }

  // ---- 2. Token-Abruf scheitert (503 / leere Antwort / ohne Hülle) oder Skript fehlt: nur der Link bleibt, kein Fehler ----
  for (const mode of ['503', 'empty', 'flat', 'script']) {
    const { ctx, pg, state } = await open({ token: mode === 'script' ? 'ok' : mode });
    if (mode === 'script') state.scriptFail = true;
    await pg.waitForSelector('.xp-s-map .xp-map-show');
    const first = pg.locator('.xp-s-map').first();
    await first.locator('.xp-map-show').click();
    await pg.waitForSelector('.xp-s-map .xp-map.is-failed');
    assert.equal(await first.locator('.xp-map-box').count(), 0, `${mode}: Kasten entfällt`);
    assert.equal(await first.locator('a.xp-map-link').count(), 1, `${mode}: Link bleibt`);
    assert.equal(state.script, mode === 'script' ? 1 : 0, `${mode}: ohne Token kein MapKit`);
    // Die zweite Karte versucht es beim eigenen Klick neu
    assert.equal(await pg.locator('.xp-s-map').nth(1).locator('.xp-map-show').count(), 1);
    await ctx.close();
  }

  // ---- 3. Englisch ----
  {
    const { ctx, pg } = await open({ lang: 'en' });
    await pg.waitForSelector('.xp-s-map .xp-map-show');
    await pg.waitForFunction(() => /Show map/.test(document.querySelector('.xp-map-show').textContent));
    assert.match(await pg.locator('a.xp-map-link').first().innerText(), /Open in Apple Maps/);
    await ctx.close();
  }

  // ---- 4. Editor: nur lesbar, nicht in der Auswahl, Speichern lässt den Abschnitt unverändert ----
  {
    const { ctx, pg, state } = await open({ owner: true, hash: '#baukasten' });
    await pg.waitForSelector('.xb-app:not([hidden]) .xb-row');
    await pg.waitForSelector('.xb-frame .xp-s-map');
    assert.ok(await pg.locator('.xb-frame .xp-map-show').first().isDisabled(), 'Vorschau lädt keine Karte');
    await pg.locator('.xb-row[data-id="karte001"] [data-open]').click();
    await pg.waitForSelector('.xb-panel .xb-h2');
    const panel = await pg.locator('.xb-panel').innerText();
    assert.match(panel, /Diesen Baustein bearbeitest du in der Xyntal-App\./);
    assert.match(panel, /Hamburg, Deutschland/);
    assert.equal(await pg.locator('.xb-panel input, .xb-panel select, .xb-panel textarea').count(), 0, 'keine Felder');
    await pg.click('[data-back]');
    await pg.click('[data-library]');
    assert.equal(await pg.locator('[data-insert="map"]').count(), 0, 'Karte nicht in der Auswahl');
    await pg.click('[data-insert="motto"]');
    await pg.waitForSelector('.xb-frame .xp-s-motto');
    await pg.click('[data-publish]');
    await pg.waitForFunction(() => document.querySelector('[data-status]') && /veröffentlicht|gespeichert/i.test(document.querySelector('[data-status]').textContent));
    const saved = state.saved.sections.filter((s) => s.type === 'map');
    assert.deepEqual(saved.find((s) => s.id === 'karte001'), city, 'Karte Stadt unverändert');
    const ex = saved.find((s) => s.id === 'karte002');
    assert.deepEqual(ex.props, exact.props, 'Karte Adresse unverändert');
    assert.ok(state.saved.sections.some((s) => s.type === 'motto'));
    await ctx.close();
  }

  // ---- 5. Editor: Karte verschieben und löschen geht, der Inhalt bleibt dabei unverändert ----
  {
    const { ctx, pg, state } = await open({ owner: true, hash: '#baukasten' });
    await pg.waitForSelector('.xb-app:not([hidden]) .xb-row');
    const order = () => state.saved.sections.map((s) => s.id);
    // Verschieben: karte001 eins nach unten (hinter karte002)
    await pg.locator('.xb-row[data-id="karte001"] [data-open]').click();
    await pg.waitForSelector('.xb-panel [data-move="1"][data-id="karte001"]');
    await pg.click('.xb-panel [data-move="1"][data-id="karte001"]');
    await pg.click('[data-publish]');
    await pg.waitForFunction(() => document.querySelector('[data-status]') && /veröffentlicht|gespeichert/i.test(document.querySelector('[data-status]').textContent));
    assert.ok(order().indexOf('karte001') > order().indexOf('karte002'), `verschoben: ${order()}`);
    assert.deepEqual(state.saved.sections.find((s) => s.id === 'karte001').props, city.props, 'Inhalt nach Verschieben unverändert');
    // Löschen
    const before = JSON.stringify(state.saved);
    if (await pg.locator('[data-back]').count()) await pg.click('[data-back]');
    await pg.locator('.xb-row[data-id="karte002"] [data-open]').click();
    await pg.waitForSelector('.xb-panel [data-del="karte002"]');
    await pg.click('.xb-panel [data-del="karte002"]');
    await pg.waitForSelector('.xb-row[data-id="karte002"]', { state: 'detached' });
    await pg.click('[data-publish]');
    await pg.waitForFunction(() => document.querySelector('[data-status]') && /veröffentlicht|gespeichert/i.test(document.querySelector('[data-status]').textContent));
    for (let i = 0; i < 50 && JSON.stringify(state.saved) === before; i++) await pg.waitForTimeout(50);
    assert.ok(!order().includes('karte002'), `gelöscht: ${order()}`);
    assert.deepEqual(state.saved.sections.find((s) => s.id === 'karte001').props, city.props, 'andere Karte bleibt unverändert');
    await ctx.close();
  }

  await browser.close();
  assert.deepEqual(errors, [], 'keine Skriptfehler');
  console.log('ok – profil-karte: Platzhalter, Laden nach Klick, Rückfall auf den Link, Editor nur lesbar, CSP');
})().catch((e) => { console.error(e); process.exit(1); });
