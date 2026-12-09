// Profil-Designs auf xyntal.com/name und /meine-karte (public/card-cosmetics.js, xcard.js, u.js, meine-karte.js).
// Start: node tests/cosmetics-einbau.cjs   (Server: python3 server.py auf Port 4173, oder PORT=… setzen)
// SHOTS=/pfad legt Bildschirmfotos ab (Desktop 1440 und Handy 390 breit).
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const base = `http://localhost:${process.env.PORT || 4173}`;
const shots = process.env.SHOTS;
const UID = '00000000-0000-0000-0000-000000000001';
const card = { handle: 'mia', name: 'Mia Berger', role: 'Entwicklung', level: 'Fortgeschritten', skills: ['Qt', 'TypeScript'], pitch: 'Ich baue ein Lern-Startup.',
  city: 'Berlin', mode: 'Hybrid', hours: 8, looking: 'Mitgründer:in', link: 'https://example.com', design: {},
  profile: { headline: 'Gründerin', about: 'Ich baue ein Lern-Startup für Azubis.', offer: 'Erfahrung mit Vertrieb', seek: 'Ein Team' } };
const LOOK = { font: 'serif', frame: 'noir.dornenrose.rahmen', deco: 'code.deko.orbit', theme: 'theme.aurora', frames: { nameplate: 'code.rahmen.gold-filigran' } };
const ENGINE = /\/(cosmetics|cosmetics-code)\.(js|css|json)(\?|$)|\/card-cosmetics\.css/;

async function open(browser, width, look) {
  const ctx = await browser.newContext({ viewport: { width, height: 1000 }, locale: 'de-DE' });
  await ctx.addInitScript(() => { try { localStorage.setItem('xyntal-lang', 'de'); } catch { /* egal */ } });
  const pg = await ctx.newPage();
  const errors = [], engine = [];
  pg.on('pageerror', (e) => errors.push(e.message));
  pg.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  pg.on('request', (r) => { if (ENGINE.test(r.url())) engine.push(r.url()); });
  await ctx.route('https://db.xyntal.de/**', (r) => r.fulfill({ contentType: 'application/json', body: 'null', headers: { 'access-control-allow-origin': '*' } }));
  await ctx.route('https://api.xyntal.de/**', (r) => r.abort());
  await pg.route('**/rest/v1/rpc/get_public_card', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify(card), headers: { 'access-control-allow-origin': '*' } }));
  await pg.route('**/rest/v1/rpc/get_card_look', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify(look), headers: { 'access-control-allow-origin': '*' } }));
  return { ctx, pg, errors, engine };
}
// Abgebrochene Anfragen an die App-API sind kein Fehler der Seite
const real = (errors) => errors.filter((e) => !/ERR_FAILED|ERR_ABORTED|Failed to load resource/.test(e));
// Kontrast (WCAG) im schlechtesten Fall: Effekt-Pixel schwarz oder weiß mit Deckkraft a über Text und Grund
const rgb = (s) => s.match(/\d+(\.\d+)?/g).slice(0, 3).map(Number);
const lum = (c) => c.map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
const ratio = (x, y) => { const a = lum(x), b = lum(y); return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05); };
const mix = (c, to, a) => c.map((v) => v * (1 - a) + to * a);
const worstContrast = (text, bgs, a) => Math.min(...bgs.flatMap((bg) => [0, 255].flatMap((t) => [0, 255].map((g) => ratio(mix(text, t, a), mix(bg, g, a))))));
// Läuft gerade irgendeine Animation einer Design-Ebene?
const runningCx = (pg) => pg.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running' && a.effect?.target?.closest?.('[class*="cx-"]')).map((a) => a.animationName || 'x'));

(async () => {
  const browser = await chromium.launch();

  // ---------- 1. xyntal.com/name mit Designs ----------
  for (const width of [1440, 390]) {
    const { ctx, pg, errors, engine } = await open(browser, width, LOOK);
    await pg.goto(`${base}/mia`);
    await pg.waitForSelector('.pf .my-card .cx-frame[data-cx-id="noir.dornenrose.rahmen"]');
    await pg.waitForSelector('.cx-deco[data-cx-id="code.deko.orbit"] svg');
    const s = await pg.evaluate(() => {
      const c = document.querySelector('.pf .my-card');
      const av = c.querySelector('.mc-avatar'), deco = c.querySelector('.cx-deco');
      return {
        page: document.querySelector('.pf').dataset.cx, head: document.querySelector('.pf-head').dataset.cx,
        theme: c.dataset.cxTheme, accent: c.style.getPropertyValue('--cx-accent').trim(),
        decoSibling: deco.parentElement === av.parentElement, decoW: deco.getBoundingClientRect().width, avW: av.getBoundingClientRect().width,
        plateFrame: !!c.querySelector('.mc-id > .cx-frame[data-cx-id="code.rahmen.gold-filigran"]'),
        hidden: [...document.querySelectorAll('.cx-frame, .cx-deco')].every((n) => n.getAttribute('aria-hidden') === 'true' && getComputedStyle(n).pointerEvents === 'none'),
        frames: document.querySelectorAll('.cx-frame').length, effects: document.querySelectorAll('.cx-effect').length,
        font: document.querySelector('[data-profile]').dataset.lookFont,
      };
    });
    assert.equal(s.page, 'publicPage', 'Seite = publicPage');
    assert.equal(s.head, 'profile', 'Profil-Kopf = profile');
    assert.equal(s.theme, 'theme.aurora', 'Farbthema auf der Karte');
    assert.equal(s.accent, '#B44CFF');
    assert.ok(s.decoSibling, 'Deko liegt neben dem Avatar (überlebt das Profilbild)');
    assert.ok(Math.abs(s.decoW - s.avW * 1.57) < 2, `Deko 1,57 × Avatar (${s.decoW} / ${s.avW})`);
    assert.ok(s.plateFrame, 'Rahmen um die Namensleiste');
    assert.ok(s.hidden, 'Ebenen aria-hidden und ohne Zeiger');
    assert.equal(s.frames, 2, 'nur Karte und Namensleiste gerahmt (Seite und Profil-Kopf ohne eigenen Rahmen)');
    assert.equal(s.effects, 0, 'ohne Effekt im look kein Effekt');
    assert.equal(s.font, 'serif', 'bisheriges Aussehen (card-look.js) bleibt');
    // Inhalt bleibt bedienbar: an den Knöpfen und Links liegt keine Ebene darüber
    for (const sel of ['.pf .my-card .mc-link', '.pf .my-card .mc-name', '[data-copy-link]']) {
      const hit = await pg.evaluate((q) => { const el = document.querySelector(q); el.scrollIntoView({ block: 'center' }); const r = el.getBoundingClientRect(); const at = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !!at && (at === el || el.contains(at)); }, sel);
      assert.ok(hit, `${sel} liegt oben`);
    }
    await pg.click('[data-copy-link]');
    await pg.waitForFunction(() => document.querySelector('[data-copy-status]').textContent.trim() !== '');
    await pg.click('.pf .my-card .mc-link', { trial: true });
    if (shots) {
      await pg.evaluate(() => window.scrollTo(0, 0));
      await pg.waitForTimeout(1600);
      await pg.screenshot({ path: `${shots}/u-${width}.png`, fullPage: width === 390 });
      await pg.locator('.pf .my-card').screenshot({ path: `${shots}/karte-${width}.png` });
    }
    // Neurendern (Sprachwechsel): alte Ebenen weg, neue da, nichts doppelt
    await pg.evaluate(() => document.dispatchEvent(new Event('xyntal:lang')));
    await pg.waitForFunction(() => document.querySelectorAll('.cx-frame').length === 2 && document.querySelectorAll('.cx-deco').length === 1);
    assert.deepEqual(real(errors), [], 'keine Konsolenfehler');
    assert.ok(engine.some((u) => /\/cosmetics\.js/.test(u)), 'Engine geladen');
    await ctx.close();
  }

  // ---------- 2. Effekt: einmal beim Öffnen, nur auf der Karte ----------
  {
    const { ctx, pg, errors } = await open(browser, 1440, { effect: 'noir.dornenrose.effekt', banner: 'code.banner.aurora', plate: 'noir.dornenrose.schild' });
    await pg.goto(`${base}/mia`);
    await pg.waitForSelector('.pf .my-card > .cx-effect.is-live');
    assert.equal(await pg.locator('.cx-effect').count(), 1, 'Effekt nur einmal (Karte)');
    assert.equal(await pg.locator('.pf .my-card .mc-cover > .cx-banner').count(), 1, 'Banner in der Banner-Fläche');
    assert.equal(await pg.locator('.cx-plate').count(), 0, 'kein Namensschild auf der Karte (nico 09.12.: das Schild zeigen die Chats)');
    await pg.evaluate(() => document.dispatchEvent(new Event('xyntal:lang')));
    await pg.waitForFunction(() => document.querySelectorAll('.cx-effect').length === 1 && document.querySelector('.cx-effect').classList.contains('is-static'));
    if (shots) await pg.locator('.pf .my-card').screenshot({ path: `${shots}/karte-effekt-banner-schild.png` });
    assert.deepEqual(real(errors), []);
    await ctx.close();
  }

  // ---------- 2b. Bild-Effekt: einblenden, hochschweben, dann dezente Spur; Text bleibt lesbar ----------
  {
    const { ctx, pg, errors } = await open(browser, 1440, { effect: 'noir.dornenrose.effekt' });
    await pg.goto(`${base}/mia`);
    await pg.waitForSelector('.pf .my-card > .cx-effect.is-live');
    const tl = await pg.evaluate(() => {
      const art = document.querySelector('.cx-effect-art');
      const a = art.getAnimations().find((x) => x.animationName === 'cx-fx-in');
      a.pause();
      const at = (ms) => { a.currentTime = ms; const cs = getComputedStyle(art); return { o: Number(cs.opacity), t: new DOMMatrix(cs.transform).m42 }; };
      return { dur: a.effect.getComputedTiming().duration, start: at(0), peak: at(1500), end: at(2600) };
    });
    assert.ok(tl.dur >= 2000 && tl.dur <= 3500, `Einblenden + Abblenden ~2,6 s (${tl.dur})`);
    assert.ok(tl.start.o < 0.05 && tl.start.t > 5, `Start unsichtbar und tiefer: ${JSON.stringify(tl.start)}`);
    assert.ok(tl.peak.o > 0.95 && Math.abs(tl.peak.t) < 1, `nach ~1,5 s voll da und oben: ${JSON.stringify(tl.peak)}`);
    assert.ok(Math.abs(tl.end.o - 0.12) < 0.01, `danach dezente Spur 0,12: ${JSON.stringify(tl.end)}`);
    // Ruhe-Deckkraft (nach dem Einblenden) gegen Name und Rolle: Kontrast ≥ 4,5:1 auch im schlechtesten Fall
    const c = await pg.evaluate(() => {
      const card = document.querySelector('.pf .my-card'), cs = getComputedStyle(card);
      // cx-fx-in steht (pausiert) am Ende: Ruhe-Deckkraft
      document.querySelector('.cx-effect-art').getAnimations().forEach((a) => { if (a.animationName === 'cx-fx-in') a.currentTime = 2600; });
      return {
        rest: Number(getComputedStyle(document.querySelector('.cx-effect-art')).opacity),
        name: getComputedStyle(card.querySelector('.mc-name')).color, role: getComputedStyle(card.querySelector('.mc-role')).color,
        bg1: cs.getPropertyValue('--mc-bg1').trim(), bg2: cs.getPropertyValue('--mc-bg2').trim(),
      };
    });
    const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
    const bgs = [hex(c.bg1), hex(c.bg2)];
    assert.ok(Math.abs(c.rest - 0.12) < 0.01, `Ruhe-Deckkraft ${c.rest}`);
    for (const k of ['name', 'role']) {
      const r = worstContrast(rgb(c[k]), bgs, c.rest);
      assert.ok(r >= 4.5, `${k}: Kontrast ${r.toFixed(2)} < 4,5 bei Effekt-Deckkraft ${c.rest}`);
      // Gegenprobe: mit der alten Ruhe-Deckkraft 0,38 wäre es zu wenig
      assert.ok(worstContrast(rgb(c[k]), bgs, 0.38) < 4.5, `${k}: Gegenprobe 0,38`);
    }
    if (shots) {
      await pg.waitForTimeout(100);
      await pg.locator('.pf .my-card').screenshot({ path: `${shots}/karte-effekt-ruhe.png` });
    }
    // nico 08.12.: nach dem Abspielen ganz weg, nicht im Hintergrund stehen lassen
    await pg.waitForSelector('.pf .my-card > .cx-effect.is-done', { state: 'attached', timeout: 6000 });
    await pg.waitForTimeout(1100);
    assert.equal(await pg.evaluate(() => getComputedStyle(document.querySelector('.cx-effect')).visibility), 'hidden', 'Effekt nach dem Abspielen weg');
    assert.deepEqual(real(errors), []);
    await ctx.close();
  }

  // ---------- 2c. Weniger Bewegung: gleich die Spur, nichts läuft ----------
  {
    const { ctx, pg, errors } = await open(browser, 1440, { effect: 'noir.dornenrose.effekt', deco: 'noir.dornenrose.deko', plate: 'noir.dornenrose.schild' });
    await pg.emulateMedia({ reducedMotion: 'reduce' });
    await pg.goto(`${base}/mia`);
    await pg.waitForSelector('.pf .my-card > .cx-effect', { state: 'attached' });
    await pg.waitForTimeout(300);
    assert.ok(Math.abs(await pg.evaluate(() => Number(getComputedStyle(document.querySelector('.cx-effect-art')).opacity)) - 0.12) < 0.01, 'reduced motion: Deckkraft 0,12');
    assert.deepEqual(await runningCx(pg), [], 'reduced motion: keine laufenden Animationen');
    assert.deepEqual(real(errors), []);
    await ctx.close();
  }

  // ---------- 2d. Ohne Bewegung (look.still): keine Animationen, Effekt als ruhiges Endbild ----------
  for (const fx of ['noir.dornenrose.effekt', 'code.effekt.glut', 'code.effekt.nordlicht']) {
    const { ctx, pg, errors } = await open(browser, 1440, { still: true, effect: fx, deco: fx.startsWith('noir.') ? 'noir.dornenrose.deko' : 'code.deko.orbit', plate: 'noir.dornenrose.schild',
      banner: 'code.banner.glut', frame: 'code.rahmen.aurora-glow', frames: { nameplate: 'code.rahmen.glut' } });
    await pg.goto(`${base}/mia`);
    await pg.waitForSelector('.pf .my-card > .cx-effect', { state: 'attached' });
    await pg.waitForTimeout(400);
    const st = await pg.evaluate(() => ({
      card: document.querySelector('.pf .my-card').classList.contains('cx-still'),
      fx: document.querySelector('.cx-effect').classList.contains('is-static'),
      live: document.querySelectorAll('.cx-effect.is-live').length,
      breathe: document.querySelectorAll('.cx-breathe').length,
      art: document.querySelector('.cx-effect-art') ? Number(getComputedStyle(document.querySelector('.cx-effect-art')).opacity) : null,
    }));
    assert.ok(st.card && st.fx && st.live === 0 && st.breathe === 0, `still: ${JSON.stringify(st)}`);
    if (st.art !== null) assert.ok(Math.abs(st.art - 0.12) < 0.01, 'still: Bild-Effekt als Spur 0,12');
    // nico 08.12.: ruhig = Effekt gar nicht zeigen (nichts bleibt hinter dem Inhalt)
    assert.equal(await pg.evaluate(() => getComputedStyle(document.querySelector('.cx-effect')).visibility), 'hidden', 'still: Effekt ausgeblendet');
    await pg.hover('.pf .my-card .mc-id');
    await pg.waitForTimeout(200);
    assert.deepEqual(await runningCx(pg), [], `still (${fx}): keine laufenden Animationen`);
    // Gegenprobe: ohne still läuft etwas
    if (fx === 'noir.dornenrose.effekt') {
      await pg.route('**/rest/v1/rpc/get_card_look', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ effect: fx, deco: 'noir.dornenrose.deko' }), headers: { 'access-control-allow-origin': '*' } }));
      await pg.reload();
      await pg.waitForSelector('.pf .my-card > .cx-effect.is-live');
      assert.ok((await runningCx(pg)).length > 0, 'Gegenprobe: ohne still laufen Animationen');
      assert.equal(await pg.evaluate(() => document.querySelector('.pf .my-card').classList.contains('cx-still')), false);
    }
    assert.deepEqual(real(errors), []);
    await ctx.close();
  }

  // ---------- 2e. „Ohne Rahmen“ je Bereich: frames[Bereich] === 'none' ----------
  {
    const { ctx, pg, errors } = await open(browser, 1440, { frame: 'noir.dornenrose.rahmen', deco: 'code.deko.orbit',
      frames: { card: 'none', nameplate: 'none', profile: 'code.rahmen.gold-filigran' } });
    await pg.goto(`${base}/mia`);
    await pg.waitForSelector('.pf-head > .cx-frame[data-cx-id="code.rahmen.gold-filigran"]');
    await pg.waitForSelector('.cx-deco[data-cx-id="code.deko.orbit"]');
    assert.equal(await pg.locator('.pf .my-card > .cx-frame').count(), 0, 'Karte: none schlägt den Standard-Rahmen');
    assert.equal(await pg.locator('.pf .my-card .mc-id > .cx-frame').count(), 0, 'Namensleiste: none');
    assert.equal(await pg.locator('.cx-frame').count(), 1, 'nur der Profil-Kopf gerahmt');
    assert.deepEqual(real(errors), []);
    await ctx.close();
  }
  // Nur Rahmen, die überall 'none' sind: keine Designs, Engine bleibt weg
  {
    const { ctx, pg, errors, engine } = await open(browser, 1440, { frame: 'noir.dornenrose.rahmen', frames: { card: 'none' } });
    await pg.goto(`${base}/mia`);
    await pg.waitForSelector('.pf .my-card[data-cx="card"]');
    await pg.waitForTimeout(500);
    assert.deepEqual(engine, [], 'frame + frames.card none: keine Engine');
    assert.deepEqual(real(errors), []);
    await ctx.close();
  }

  // ---------- 3. Ohne Designs: Engine wird gar nicht geladen ----------
  for (const look of [{ font: 'serif' }, null, { deco: 'none', frames: {} }, { still: true }]) {
    const { ctx, pg, errors, engine } = await open(browser, 1440, look);
    await pg.goto(`${base}/mia`);
    await pg.waitForSelector('.pf .my-card[data-cx="card"]');
    await pg.waitForTimeout(500);
    assert.deepEqual(engine, [], `keine Engine-Dateien bei ${JSON.stringify(look)}`);
    assert.equal(await pg.evaluate(() => typeof window.XyntalCosmetics), 'undefined');
    assert.equal(await pg.locator('[class*="cx-"]').count(), 0, 'keine cx-Ebenen oder -Klassen');
    assert.deepEqual(real(errors), []);
    await ctx.close();
  }

  // ---------- 4. /meine-karte: eigene Karte, nur mit Gestaltungspaket ----------
  for (const allowed of [true, false]) {
    const stub = `window.supabase = { createClient: () => ({
      auth: { getSession: async () => ({ data: { session: { user: { id: '${UID}', email: 'mia@example.com', email_confirmed_at: '2026-01-01' } } } }),
        onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }), mfa: { getAuthenticatorAssuranceLevel: async () => ({ data: { currentLevel: 'aal1', nextLevel: 'aal1' } }) } },
      from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null }) }) }) }),
      rpc: async (name) => { const r = await fetch('/__rpc/' + name, { method: 'POST' }); return { data: await r.json(), error: null }; },
      storage: { from: () => ({}) },
    }) };`;
    const { ctx, pg, errors, engine } = await open(browser, 1440, null);
    await pg.route('**/vendor/supabase.js*', (r) => r.fulfill({ contentType: 'text/javascript', body: stub }));
    await pg.route('**/__rpc/*', (r) => {
      const name = new URL(r.request().url()).pathname.split('/').pop();
      const body = name === 'get_my_card' ? { ...card, is_public: true } : name === 'get_my_profile' ? [{ id: UID, name: 'Mia' }]
        : name === 'get_my_card_look' ? { look: LOOK, allowed, pack: allowed } : null;
      return r.fulfill({ contentType: 'application/json', body: JSON.stringify(body) });
    });
    await pg.goto(`${base}/meine-karte`);
    await pg.waitForSelector('[data-mk-app]:not([hidden])');
    if (allowed) {
      await pg.waitForSelector('[data-my-card] .cx-frame[data-cx-id="noir.dornenrose.rahmen"]');
      await pg.waitForSelector('[data-my-card] .cx-deco[data-cx-id="code.deko.orbit"]');
      // Der Editor schreibt das Avatar-Innere neu (Name tippen): die Deko bleibt
      await pg.fill('#bf-name', 'Nora');
      await pg.waitForTimeout(300);
      assert.equal(await pg.locator('[data-my-card] .cx-deco').count(), 1, 'Deko überlebt das Neuzeichnen');
      if (shots) await pg.locator('[data-my-card]').screenshot({ path: `${shots}/meine-karte.png` });
    } else {
      await pg.waitForTimeout(600);
      assert.deepEqual(engine, [], 'ohne Paket keine Engine');
    }
    assert.deepEqual(real(errors), []);
    await ctx.close();
  }

  await browser.close();
  console.log('cosmetics-einbau: ok');
})().catch((e) => { console.error(e); process.exit(1); });
