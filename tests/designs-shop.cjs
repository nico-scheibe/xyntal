// Profil-Designs im Profil (/profil#designs, public/designs-shop.js): Galerie, Anprobe, Rahmen je Bereich,
// Anlegen mit und ohne Gestaltungspaket, Gutschein, ohne Karte, Handy-Sheet, weniger Bewegung.
// Start: node tests/designs-shop.cjs   (Server: python3 server.py auf Port 4173, oder PORT=… setzen)
// SHOTS=/pfad legt Bildschirmfotos ab (deviceScaleFactor 1).
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const base = `http://localhost:${process.env.PORT || 4173}`;
const shots = process.env.SHOTS;
const UID = '00000000-0000-0000-0000-000000000001';
const OLD = { font: 'serif', fx: 'glow', avatar: 'rounded', cursor: 'dot', music: `${UID}/11111111-2222-3333-4444-555555555555.mp3`, music_own: true, music_title: 'Mein Track', wl: true, wl_text: 'Sei dabei' };
const DESIGN = ['deco', 'frame', 'plate', 'effect', 'bubble', 'banner', 'theme', 'frames', 'still'];
const stub = `(() => {
  const res = (v) => ({ data: v, error: null });
  const chain = () => new Proxy(function () {}, { get: (t, k) => k === 'then' ? (ok) => ok(res(null)) : chain(), apply: () => chain() });
  window.supabase = { createClient: () => ({
    auth: { getSession: async () => res({ session: localStorage.getItem('test-ohne-sitzung') ? null : { user: { id: '${UID}', email: 'mia@example.com', email_confirmed_at: '2026-01-01' } } }),
      getUser: async () => res({ user: { id: '${UID}', email: 'mia@example.com' } }),
      onAuthStateChange: () => res({ subscription: { unsubscribe() {} } }),
      mfa: { getAuthenticatorAssuranceLevel: async () => res({ currentLevel: 'aal1', nextLevel: 'aal1' }), listFactors: async () => res({ all: [], totp: [] }) } },
    from: () => chain(), channel: () => chain(), removeChannel: () => {}, storage: { from: () => chain() }, functions: chain(),
    rpc: async (name, args) => { const r = await fetch('/__rpc/' + name, { method: 'POST', body: JSON.stringify(args || {}) }); const j = await r.json(); return r.ok ? { data: j, error: null } : { data: null, error: j, status: r.status }; },
  }) };
})();`;

// Datenbank im Kleinen: save_my_card_look (Designs nur mit Paket; ohne Paket bleiben gespeicherte Designs,
// nur Entfernen wirkt; still frei), no_card ohne Karte
function db(opts) {
  const s = { look: { ...OLD, ...(opts.look || {}) }, allowed: !!opts.allowed, card: opts.card !== false, saves: [] };
  s.state = () => ({ look: s.look, allowed: s.allowed, pack: s.allowed, options: {} });
  s.handle = (name, args) => {
    if (name === 'get_my_profile') return [200, [{ id: UID, name: opts.name || 'Mia Berger', headline: 'Gründerin · baut ein Lern-Startup', is_premium: false, is_admin: false }]];
    if (name === 'get_my_card') return [200, s.card ? { handle: 'mia', name: opts.name || 'Mia Berger', role: 'Entwicklung', level: 'Fortgeschritten', skills: ['Qt', 'TypeScript'], pitch: 'Ich baue ein Lern-Startup.', design: {}, is_public: true } : null];
    if (name === 'get_my_card_look') return [200, s.state()];
    if (name === 'redeem_design_voucher') { const ok = args.p_code.toUpperCase() === 'XY-ABCD-EFGH'; if (ok) s.allowed = true; return [200, ok ? { ok: true, already: false } : { ok: false, error: 'invalid' }]; }
    if (name === 'save_my_card_look') {
      s.saves.push(args.p_look);
      if (!s.card) return [400, { message: 'XYNTAL_LOOK:no_card', code: 'P0002' }];
      const clean = {}, prev = s.look, sent = args.p_look;
      for (const [k, v] of Object.entries(sent)) if (!DESIGN.includes(k) || (k === 'still' ? v === true : s.allowed)) clean[k] = v;
      if (!s.allowed) {
        for (const k of DESIGN) if (k !== 'still' && k !== 'frames' && typeof sent[k] === 'string' && sent[k] !== 'none' && prev[k]) clean[k] = prev[k];
        const fr = {};
        for (const a of Object.keys(sent.frames || {})) if (prev.frames && prev.frames[a]) fr[a] = prev.frames[a];
        if (Object.keys(fr).length) clean.frames = fr;
      }
      s.look = clean;
      return [200, s.state()];
    }
    return [200, null];
  };
  return s;
}

async function open(browser, opts) {
  const ctx = await browser.newContext({ viewport: { width: opts.width || 1440, height: opts.height || 960 }, deviceScaleFactor: 1, locale: 'de-DE', reducedMotion: opts.reduced ? 'reduce' : 'no-preference' });
  await ctx.addInitScript(() => { try { localStorage.setItem('xyntal-lang', 'de'); } catch { /* egal */ } });
  if (opts.init) await ctx.addInitScript(opts.init);
  const pg = await ctx.newPage();
  const errors = [];
  pg.on('pageerror', (e) => errors.push(e.message));
  pg.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|ERR_FAILED|ERR_ABORTED/.test(m.text())) errors.push(m.text()); });
  await ctx.route('https://db.xyntal.de/**', (r) => r.fulfill({ contentType: 'application/json', body: 'null', headers: { 'access-control-allow-origin': '*' } }));
  await ctx.route('https://api.xyntal.de/**', (r) => r.abort());
  await pg.route('**/vendor/supabase.js*', (r) => r.fulfill({ contentType: 'text/javascript', body: stub }));
  const s = db(opts);
  await pg.route('**/__rpc/*', async (r) => {
    const name = new URL(r.request().url()).pathname.split('/').pop();
    const [status, body] = s.handle(name, JSON.parse(r.request().postData() || '{}'));
    await r.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
  });
  await pg.goto(`${base}/profil${opts.path || '#designs'}`);
  if (opts.noWait) return { ctx, pg, errors, s };
  await pg.waitForSelector('[data-ds-pack]', { timeout: 15000 });
  return { ctx, pg, errors, s };
}
const shot = async (pg, name, opts) => { if (shots) await pg.screenshot({ path: `${shots}/${name}.png`, ...(opts || {}) }); };
const status = (pg) => pg.locator('[data-ds-status]').innerText();
const waitStatus = (pg, text) => pg.waitForFunction((x) => (document.querySelector('[data-ds-status]') || {}).textContent?.includes(x), text, { timeout: 8000 });
const stage = (pg, sel) => pg.locator(`[data-ds-stage] ${sel}`);
const pressed = (pg, id) => pg.locator(`[data-ds-item="${id}"]`).getAttribute('aria-pressed');

(async () => {
  const browser = await chromium.launch();

  // ---------- 1. Galerie, Anprobe, Rahmen je Bereich, Verwerfen (ohne Paket) ----------
  {
    const { ctx, pg, errors, s } = await open(browser, {});
    assert.equal(await pg.locator('#tab-designs').getAttribute('aria-selected'), 'true', 'Reiter #designs offen');
    assert.equal(await pg.locator('#panel-title').innerText(), 'Profil-Designs', 'h1 Profil-Designs');
    assert.equal(await pg.locator('[data-ds-pack]').count(), 13, 'neun Farb- und vier Noir-Pakete');
    assert.ok(await pg.locator('[data-ds-item]').count() >= 20, 'Einzelteile');
    assert.ok(await pg.locator('.ds-packbox [data-buy-pack]').isVisible(), 'ohne Paket: Kauf-Box');
    assert.match(await pg.locator('[data-ds-pack="noir.x-siegel"]').getAttribute('aria-label'), /^X-Siegel, Paket mit 5 Teilen, im Gestaltungspaket – anprobieren$/);
    assert.match(await pg.locator('[data-ds-item="noir.x-siegel.deko"]').getAttribute('aria-label'), /^X-Siegel – Avatar-Deko, im Gestaltungspaket – anprobieren$/);
    assert.ok((await pg.locator('.ds-mine').innerText()).includes('Noch nichts angelegt.'), 'leerer Zustand');
    assert.equal(await pg.locator('[data-ds-bar]').isVisible(), false, 'Aktionsleiste nur bei Änderungen');
    // Seitenleiste und Übersicht führen hierher
    assert.equal(await pg.locator('.pov-tile[href="#designs"]').count(), 1);
    await pg.waitForTimeout(600);
    await shot(pg, '1-galerie-1440');

    // Paket anprobieren: alle Teile auf der Bühne
    await pg.click('[data-ds-pack="noir.x-siegel"]');
    await waitStatus(pg, 'Paket X-Siegel anprobiert');
    await pg.waitForSelector('[data-ds-stage] .my-card > .cx-frame[data-cx-id="noir.x-siegel.rahmen"]');
    await pg.waitForSelector('[data-ds-stage] .cx-deco[data-cx-id="noir.x-siegel.deko"]');
    await pg.waitForSelector('[data-ds-stage] .ds-member .cx-plate[data-cx-id="noir.x-siegel.schild"]');
    await pg.waitForSelector('[data-ds-stage] .ds-msg.is-mine .cx-frame[data-cx-id="noir.x-siegel.nachricht"]');
    await pg.waitForSelector('[data-ds-stage] .my-card > .cx-effect[data-cx-id="noir.x-siegel.effekt"]');
    assert.equal(await pg.locator('[data-ds-count]').innerText(), 'Anprobe · 5 Änderungen');
    assert.equal(await pg.locator('[data-ds-part]:checked').count(), 5, 'alle Teile des Pakets an');
    assert.ok((await pg.locator('[data-ds-trypack]').innerText()).includes('Paket X-Siegel · 5 Teile'));
    assert.equal(await pg.locator('[data-ds-save]').innerText(), 'Freischalten und anlegen');
    assert.equal(await pg.locator('[data-ds-stage] select[data-ds-area="message"]').isDisabled(), true, 'Chat-Rahmen aus, wenn Nachrichten-Design gesetzt');
    // Nachrichten-Designs: ehrlicher Hinweis (Chat noch ohne Designs) an Bühne, Platz und Paket-Kachel
    assert.equal(await pg.locator('.ds-surf-message [data-ds-soon]').innerText(), 'Im Chat bald verfügbar');
    assert.ok((await pg.locator('.ds-mine').innerText()).includes('Im Chat bald verfügbar'), 'Hinweis am Platz Nachrichten-Design');
    assert.equal(await pg.locator('[data-ds-pack="noir.x-siegel"] [data-ds-soon]').count(), 1, 'Paket mit Nachrichten-Design');
    assert.equal(await pg.locator('[data-ds-pack="pack.aurora"] [data-ds-soon]').count(), 0, 'Paket ohne Nachrichten-Design');
    assert.ok(!(await pg.locator('.ds-intro').innerText()).includes('Chat'), 'kein Chat-Versprechen');
    // Fremde Nachricht bleibt ungestaltet
    assert.equal(await stage(pg, '.ds-msg:not(.is-mine) .cx-frame').count(), 0);
    await pg.evaluate(() => scrollTo(0, document.querySelector('.ds-cols').getBoundingClientRect().top + scrollY - 96));
    await pg.waitForTimeout(3200);
    await shot(pg, '2-anprobe-noir-1440');

    // Teil abhaken: Effekt raus
    await pg.locator('[data-ds-part="noir.x-siegel.effekt"]').uncheck();
    await pg.waitForFunction(() => !document.querySelector('[data-ds-stage] .cx-effect'));
    assert.equal(await pg.locator('[data-ds-count]').innerText(), 'Anprobe · 4 Änderungen');

    // Teil-Klick ersetzt den Platz
    await pg.click('[data-ds-filter="avatarDecoration"]');
    assert.equal(await pg.locator('[data-ds-grid] [data-ds-item]:not([data-type="avatarDecoration"])').count(), 0, 'Filter Avatar-Dekos');
    await pg.click('[data-ds-item="code.deko.orbit"]');
    await waitStatus(pg, 'Orbit anprobiert');
    await pg.waitForSelector('[data-ds-stage] .cx-deco[data-cx-id="code.deko.orbit"]');
    assert.equal(await stage(pg, '.cx-deco[data-cx-id="noir.x-siegel.deko"]').count(), 0);
    assert.equal(await pressed(pg, 'code.deko.orbit'), 'true');
    assert.equal(await pg.locator('[data-ds-part="noir.x-siegel.deko"]').isChecked(), false, 'Paket-Teil abgehakt');
    assert.equal(await pg.locator('[data-ds-save]').innerText(), 'Freischalten und anlegen');

    // Rahmen je Bereich: Namensschild auf der Bühne umschalten, Auswahl in „Dein Design“ zieht mit
    await pg.selectOption('[data-ds-stage] select[data-ds-area="nameplate"]', 'code.rahmen.gold-filigran');
    await pg.waitForSelector('[data-ds-stage] .ds-member > .cx-frame[data-cx-id="code.rahmen.gold-filigran"]');
    assert.equal(await pg.locator('.ds-mine select[data-ds-area="nameplate"]').inputValue(), 'code.rahmen.gold-filigran');
    assert.equal(await pg.locator('[data-ds-stage] select[data-ds-area="nameplate"]').getAttribute('aria-label'), 'Rahmen für Namensschild');
    // Standard-Rahmen gilt nur für die Karte: Profil-Kopf ohne eigenen Rahmen bleibt ohne (wie die echte Anzeige)
    assert.equal(await stage(pg, '.ds-phead > .cx-frame').count(), 0, 'Profil-Kopf ohne Rahmen');
    assert.equal(await pg.locator('[data-ds-stage] select[data-ds-area="profile"]').inputValue(), '');
    assert.equal(await pg.locator('[data-ds-stage] select[data-ds-area="profile"] option').first().innerText(), 'Ohne Rahmen');
    assert.equal(await pg.locator('[data-ds-stage] select[data-ds-area="card"]').inputValue(), 'noir.x-siegel.rahmen', 'Karten-Select = Platz „Rahmen der Karte“');
    assert.ok((await pg.locator('.ds-mine').innerText()).includes('Rahmen der Karte'));
    // Karte ohne Rahmen: Platz leer, Paket-Teil abgehakt
    await pg.selectOption('.ds-mine select[data-ds-area="card"]', '');
    await pg.waitForFunction(() => !document.querySelector('[data-ds-stage] .my-card > .cx-frame'));
    assert.equal(await pg.locator('[data-ds-stage] select[data-ds-area="card"]').inputValue(), '');
    assert.equal(await pg.locator('[data-ds-part="noir.x-siegel.rahmen"]').isChecked(), false);
    assert.equal(await pg.locator('[data-ds-remove="frame"]').count(), 0, 'Rahmen der Karte: Keins');

    // Verwerfen: alles wie gespeichert
    await pg.click('[data-ds-discard]');
    await pg.waitForFunction(() => document.querySelector('[data-ds-bar]').hidden);
    assert.equal(await pg.locator('[data-ds-stage]').locator('.cx-frame, .cx-deco, .cx-plate').count(), 0, 'Bühne ohne Designs');
    assert.equal(await pressed(pg, 'code.deko.orbit'), 'false');
    assert.equal(s.saves.length, 0, 'Verwerfen speichert nichts');

    // ---------- 2. Ohne Paket: Dialog, Esc, Gutschein ----------
    await pg.click('[data-ds-filter="all"]');
    await pg.click('[data-ds-pack="pack.nordlicht"]');
    await pg.waitForSelector('[data-ds-stage] .my-card[data-cx-theme="theme.nordlicht"]');
    await pg.evaluate(() => scrollTo(0, document.querySelector('.ds-cols').getBoundingClientRect().top + scrollY - 96));
    await pg.waitForTimeout(3200);
    await shot(pg, '3-anprobe-farbe-1440');
    await pg.click('[data-ds-save]');
    await pg.waitForSelector('[data-ds-dlg][open]');
    assert.equal(await pg.evaluate(() => document.activeElement.id), 'ds-dlg-title', 'Fokus auf der Überschrift');
    assert.ok((await pg.locator('[data-ds-dlg-text]').innerText()).startsWith('Du hast 5 Designs anprobiert.'));
    assert.ok(await pg.locator('[data-ds-dlg] [data-buy-pack]').isVisible(), 'Kaufen im Dialog');
    await shot(pg, '6-dialog-ohne-paket');
    await pg.keyboard.press('Escape');
    await pg.waitForSelector('[data-ds-dlg]:not([open])', { state: 'attached' });
    assert.equal(await pg.evaluate(() => document.activeElement.hasAttribute('data-ds-save')), true, 'Fokus zurück auf „Freischalten und anlegen“');
    assert.equal(s.saves.length, 0);
    await pg.click('[data-ds-save]');
    await pg.fill('[data-ds-dlg] [data-voucher] input', 'falsch');
    await pg.click('[data-ds-dlg] [data-voucher] button');
    await pg.waitForFunction(() => document.querySelector('[data-ds-dlg-status]').textContent.includes('gibt es nicht'));
    await pg.fill('[data-ds-dlg] [data-voucher] input', 'xy-abcd-efgh');
    await pg.click('[data-ds-dlg] [data-voucher] button');
    await waitStatus(pg, 'Gutschein eingelöst – dein Design ist angelegt ✓');
    assert.equal(await pg.locator('[data-ds-dlg][open]').count(), 0, 'Dialog zu');
    const v = s.saves.at(-1);
    for (const [k, val] of Object.entries(OLD)) assert.deepEqual(v[k], val, `alter Schlüssel ${k} bleibt`);
    assert.equal(v.theme, 'theme.nordlicht');
    assert.equal(v.frame, 'code.rahmen.nordlicht');
    assert.equal(v.deco, 'code.deko.orbit');
    assert.equal(v.effect, 'code.effekt.nordlicht');
    assert.equal(v.banner, 'code.banner.nordlicht');
    assert.equal(v.frames, undefined);
    assert.ok((await pg.locator('.ds-packbox').innerText()).includes('Gestaltungspaket aktiv'), 'Paket aktiv');
    assert.equal(await pg.locator('[data-ds-pack="pack.nordlicht"] [data-ds-state]').innerText(), '✓ Angelegt');
    assert.match(await pg.locator('[data-ds-pack="pack.nordlicht"]').getAttribute('aria-label'), /, angelegt – anprobieren$/);

    // ---------- 3. Mit Paket: Paket komplett anlegen, Rahmen je Bereich, Ohne Bewegung, Entfernen ----------
    await pg.click('[data-ds-pack="noir.mondsichel"]');
    assert.equal(await pg.locator('[data-ds-save]').innerText(), 'Paket komplett anlegen');
    await pg.click('.ds-areas summary');
    await pg.selectOption('.ds-mine select[data-ds-area="page"]', 'code.rahmen.8-bit');
    await pg.check('[data-ds-still]');
    assert.equal(await pg.locator('[data-ds-still]').isChecked(), true);
    await pg.waitForFunction(() => document.querySelector('[data-ds-stage] .my-card').classList.contains('cx-still'));
    await pg.click('[data-ds-save]');
    await waitStatus(pg, 'Mondsichel ist angelegt ✓');
    const w = s.saves.at(-1);
    assert.equal(w.deco, 'noir.mondsichel.deko');
    assert.equal(w.plate, 'noir.mondsichel.schild');
    assert.equal(w.bubble, 'noir.mondsichel.nachricht');
    assert.equal(w.theme, 'theme.nordlicht', 'Theme aus dem vorigen Paket bleibt');
    assert.deepEqual(w.frames, { page: 'code.rahmen.8-bit' }, 'frames.page (nicht publicPage)');
    assert.equal(w.still, true);
    assert.equal(w.music_title, 'Mein Track');
    assert.equal(await pg.locator('[data-ds-bar]').isVisible(), false, 'nach dem Anlegen keine Änderungen');
    // Entfernen (Platz „Theme“) und anlegen
    await pg.click('[data-ds-remove="theme"]');
    assert.equal(await pg.locator('[data-ds-count]').innerText(), 'Anprobe · 1 Änderung');
    assert.equal(await pg.locator('[data-ds-save]').innerText(), 'Anlegen');
    await pg.click('[data-ds-save]');
    await waitStatus(pg, 'Dein Design ist angelegt ✓');
    assert.equal(s.saves.at(-1).theme, undefined);
    assert.equal(s.saves.at(-1).wl_text, 'Sei dabei');
    // „Ändern“ setzt den Filter und fokussiert die erste Kachel
    await pg.click('[data-ds-change="nameplate"]');
    assert.equal(await pg.evaluate(() => document.activeElement.dataset.type), 'nameplate');
    assert.deepEqual(errors, [], 'keine Konsolenfehler (Desktop)');
    await ctx.close();
  }

  // ---------- 3b. Gespeichert mit frames.card = 'none': Bühne wie die echte Anzeige ----------
  {
    const look = { frame: 'noir.x-siegel.rahmen', frames: { card: 'none', nameplate: 'none', profile: 'code.rahmen.gold-filigran' } };
    const { ctx, pg, errors, s } = await open(browser, { allowed: true, look });
    await pg.waitForSelector('[data-ds-stage] .ds-phead > .cx-frame[data-cx-id="code.rahmen.gold-filigran"]');
    assert.equal(await stage(pg, '.my-card > .cx-frame').count(), 0, 'Karte ohne Rahmen trotz Standard-Rahmen');
    assert.equal(await stage(pg, '.ds-member > .cx-frame').count(), 0, 'Namensschild ohne Rahmen');
    assert.equal(await pg.locator('[data-ds-stage] select[data-ds-area="card"]').inputValue(), '');
    assert.equal(await pg.locator('[data-ds-bar]').isVisible(), false, 'keine Änderung durchs Laden');
    await pg.check('[data-ds-still]');
    await pg.click('[data-ds-save]');
    await waitStatus(pg, 'Dein Design ist angelegt ✓');
    const v = s.saves.at(-1);
    assert.equal(v.frame, undefined, 'kein Standard-Rahmen mehr');
    assert.deepEqual(v.frames, { profile: 'code.rahmen.gold-filigran' });
    assert.deepEqual(errors, []);
    await ctx.close();
  }

  // ---------- 3a. Paket mit mehreren Teilen je Platz (Kirschblüte: 7 Rahmen, 5 Dekos) ----------
  // Anprobiert und angelegt wird je Platz genau der Grundteil; vorher Getragenes kommt beim Verwerfen zurück;
  // „Angelegt“ gilt, sobald auf jedem Platz irgendein Teil des Pakets liegt.
  {
    const look = { frame: 'code.rahmen.magma', deco: 'noir.x-siegel.deko' };
    const { ctx, pg, errors, s } = await open(browser, { allowed: true, look });
    const kb = '[data-ds-pack="pack.kirschbluete"]';
    assert.match(await pg.locator(kb).getAttribute('aria-label'), /^Kirschblüte, Paket mit 15 Teilen – anprobieren$/);
    await pg.click(kb);
    await waitStatus(pg, 'Paket Kirschblüte anprobiert');
    assert.equal(await pg.locator('[data-ds-stage] select[data-ds-area="card"]').inputValue(), 'code.rahmen.kirschbluete', 'Grundrahmen, nicht die letzte Variante');
    await pg.waitForSelector('[data-ds-stage] .my-card > .cx-frame[data-cx-id="code.rahmen.kirschbluete"]');
    assert.equal(await pressed(pg, 'code.deko.kirschbluete'), 'true', 'Grund-Deko an');
    assert.equal(await pressed(pg, 'code.deko.kb-orbit'), 'false', 'Variante nicht an');
    assert.equal(await pg.locator('[data-ds-part]:checked').count(), 5, 'je Platz ein Teil angehakt');
    assert.equal(await pg.locator('[data-ds-save]').innerText(), 'Paket komplett anlegen');
    // Variante desselben Platzes anhaken: ersetzt den Grundteil, Paket bleibt komplett
    await pg.check('[data-ds-part="code.rahmen.kb-kamon"]');
    assert.equal(await pg.locator('[data-ds-part="code.rahmen.kirschbluete"]').isChecked(), false, 'Grundrahmen abgehakt');
    assert.equal(await pg.locator('[data-ds-part]:checked').count(), 5);
    assert.equal(await pg.locator('[data-ds-save]').innerText(), 'Paket komplett anlegen');
    // Rahmen abhaken: vorher getragener Rahmen kommt zurück (nicht eine Paket-Variante)
    await pg.uncheck('[data-ds-part="code.rahmen.kb-kamon"]');
    assert.equal(await pg.locator('[data-ds-stage] select[data-ds-area="card"]').inputValue(), 'code.rahmen.magma', 'voriger Rahmen zurück');
    assert.equal(await pg.locator('[data-ds-save]').innerText(), 'Auswahl anlegen');
    // Paket ein zweites Mal anprobieren: prev bleibt der Stand vor dem Paket
    await pg.click(kb);
    await pg.click(kb);
    await pg.click('[data-ds-discard]');
    assert.equal(await pg.locator('[data-ds-stage] select[data-ds-area="card"]').inputValue(), 'code.rahmen.magma');
    assert.equal(await pressed(pg, 'noir.x-siegel.deko'), 'false', 'gespeichert, nicht in Anprobe');
    // Komplett anlegen: je Platz genau der Grundteil
    await pg.click(kb);
    await pg.click('[data-ds-save]');
    await waitStatus(pg, 'Kirschblüte ist angelegt ✓');
    const k = s.saves.at(-1);
    assert.equal(k.frame, 'code.rahmen.kirschbluete');
    assert.equal(k.deco, 'code.deko.kirschbluete');
    assert.equal(k.theme, 'theme.kirschbluete');
    assert.equal(k.effect, 'code.effekt.kirschbluete');
    assert.equal(k.banner, 'code.banner.kirschbluete');
    assert.equal(await pg.locator(`${kb} [data-ds-state]`).innerText(), '✓ Angelegt');
    assert.match(await pg.locator(kb).getAttribute('aria-label'), /, angelegt – anprobieren$/);
    // Variante anlegen: Paket gilt weiter als angelegt
    await pg.click('[data-ds-item="code.deko.kb-orbit"]');
    await pg.click('[data-ds-save]');
    await waitStatus(pg, 'Dein Design ist angelegt ✓');
    assert.equal(s.saves.at(-1).deco, 'code.deko.kb-orbit');
    assert.equal(await pg.locator(`${kb} [data-ds-state]`).innerText(), '✓ Angelegt', 'Variante zählt als Teil des Pakets');
    assert.deepEqual(errors, [], 'keine Konsolenfehler (Paket mit Varianten)');
    await ctx.close();
  }

  // ---------- 3c. Ohne Paket (z. B. zurückgenommen): gespeicherte Designs bleiben, Entfernen wirkt ----------
  {
    const look = { deco: 'noir.x-siegel.deko', frame: 'noir.x-siegel.rahmen', theme: 'theme.glut', frames: { card: 'code.rahmen.magma', page: 'code.rahmen.8-bit' } };
    const { ctx, pg, errors, s } = await open(browser, { look });
    assert.ok((await pg.locator('.ds-mine').innerText()).includes('Nicht freigeschaltet – andere sehen es nicht'));
    // Nur „Ohne Bewegung“: Anlegen ohne Dialog, alle Designs bleiben gespeichert
    await pg.check('[data-ds-still]');
    assert.equal(await pg.locator('[data-ds-save]').innerText(), 'Anlegen');
    await pg.click('[data-ds-save]');
    await waitStatus(pg, 'Dein Design ist angelegt ✓');
    for (const k of Object.keys(look)) assert.deepEqual(s.look[k], look[k], `${k} bleibt gespeichert`);
    assert.equal(s.look.still, true);
    // Entfernen (Theme): wirkt ohne Paket
    await pg.click('[data-ds-remove="theme"]');
    await pg.click('[data-ds-save]');
    await waitStatus(pg, 'Dein Design ist angelegt ✓');
    assert.equal(s.look.theme, undefined, 'Theme entfernt');
    assert.equal(s.look.deco, 'noir.x-siegel.deko', 'Rest bleibt');
    assert.deepEqual(s.look.frames, look.frames, 'frames bleiben');
    assert.deepEqual(errors, []);
    await ctx.close();
  }

  // ---------- 3d. Paket zwischendurch weg: kein Erfolg, sondern der Paket-Dialog ----------
  {
    const { ctx, pg, errors, s } = await open(browser, { allowed: true, look: { deco: 'noir.x-siegel.deko' } });
    s.allowed = false;
    await pg.click('[data-ds-item="code.deko.orbit"]');
    assert.equal(await pg.locator('[data-ds-save]').innerText(), 'Anlegen');
    await pg.click('[data-ds-save]');
    await pg.waitForSelector('[data-ds-dlg][open]');
    assert.ok(!(await status(pg)).includes('angelegt ✓'), 'keine Erfolgsmeldung');
    assert.equal(s.look.deco, 'noir.x-siegel.deko', 'altes Design bleibt');
    assert.equal(await pressed(pg, 'code.deko.orbit'), 'true', 'Anprobe bleibt');
    assert.equal(await pg.locator('[data-ds-save]').innerText(), 'Freischalten und anlegen');
    assert.deepEqual(errors, []);
    await ctx.close();
  }

  // ---------- 3e. Englisch: Teil- und Typnamen übersetzt ----------
  {
    const init = () => { try { localStorage.setItem('xyntal-lang', 'en'); } catch { /* egal */ } };
    const { ctx, pg, errors } = await open(browser, { init });
    assert.match(await pg.locator('[data-ds-item="noir.x-siegel.deko"]').getAttribute('aria-label'), /^X-Siegel – Avatar decoration, /);
    assert.equal(await pg.locator('[data-ds-item="noir.x-siegel.deko"] .ds-tile-text b').innerText(), 'Avatar decoration');
    assert.equal(await pg.locator('[data-ds-item="code.effekt.glut"] .ds-tile-text b').innerText(), 'Flying sparks');
    assert.equal(await pg.locator('[data-ds-item="code.deko.kirschbluete"] .ds-tile-text b').innerText(), 'Cherry blossom');
    assert.equal(await pg.locator('.ds-surf-message [data-ds-soon]').innerText(), 'Coming soon to chat');
    assert.deepEqual(errors, []);
    await ctx.close();
  }

  // ---------- 4. Ohne Karte: Hinweis statt Anlegen ----------
  {
    const { ctx, pg, errors } = await open(browser, { card: false, allowed: true });
    await pg.click('[data-ds-item="noir.dornenrose.rahmen"]');
    await pg.waitForSelector('[data-ds-nocard]:not([hidden])');
    assert.equal(await pg.locator('[data-ds-save]').isVisible(), false, 'kein Anlegen ohne Karte');
    assert.ok((await pg.locator('[data-ds-nocard]').innerText()).includes('Leg zuerst deine Xyntal-Karte an.'));
    assert.equal(await pg.locator('[data-ds-nocard] a[href="#karte"]').count(), 1);
    assert.deepEqual(errors, []);
    await ctx.close();
  }

  // ---------- 5. Langer Name, Stripe-Rückkehr mit Anprobe ----------
  {
    const init = () => { try { sessionStorage.setItem('xy-pack-buy', 'designs'); sessionStorage.setItem('xy-designs-try', JSON.stringify({ draft: { deco: 'noir.dornenrose.deko', frame: 'erfunden.gibtsnicht' }, pack: null })); } catch { /* egal */ } };
    const { ctx, pg, errors } = await open(browser, { init, path: '?checkout=success#designs', name: 'Maximiliane Alexandra von Hohenberg-Schwarzenfels' });
    await waitStatus(pg, 'Deine Anprobe ist noch da');
    await pg.waitForSelector('[data-ds-stage] .cx-deco[data-cx-id="noir.dornenrose.deko"]');
    assert.equal(await pg.locator('[data-ds-count]').innerText(), 'Anprobe · 1 Änderung', 'unbekannte Kennung nicht übernommen');
    const ell = await pg.evaluate(() => { const b = document.querySelector('[data-ds-name]'); return b.scrollWidth > b.clientWidth && b.title.includes('Hohenberg'); });
    assert.ok(ell, 'Namensschild einzeilig mit Ellipse, voller Name im title');
    assert.equal(await pg.evaluate(() => sessionStorage.getItem('xy-pack-buy')), null, 'Kauf-Merker verbraucht');
    assert.deepEqual(errors, []);
    await ctx.close();
  }

  // ---------- 6. 390 px: Sheet öffnet und schließt, Fokus kehrt zurück ----------
  {
    const { ctx, pg, errors } = await open(browser, { width: 390, height: 844 });
    assert.equal(await pg.locator('[data-ds-side]').isVisible(), false, 'Bühne zu');
    const chips = await pg.locator('[data-ds-chips]').evaluate((n) => n.scrollWidth > n.clientWidth && getComputedStyle(n).overflowX === 'auto');
    assert.ok(chips, 'Filter horizontal scrollbar');
    await pg.waitForTimeout(500);
    await pg.evaluate(() => document.getElementById('ds-packs-head').scrollIntoView());
    await pg.evaluate(() => scrollBy(0, -12));
    await pg.waitForTimeout(300);
    await shot(pg, '4-galerie-390', { fullPage: false });
    await pg.locator('[data-ds-pack="noir.rabenschwinge"]').scrollIntoViewIfNeeded();
    await pg.click('[data-ds-pack="noir.rabenschwinge"]');
    await pg.waitForSelector('[data-ds-side][role="dialog"][aria-modal="true"]:not([hidden])');
    assert.equal(await pg.evaluate(() => document.activeElement.id), 'ds-sheet-title', 'Fokus auf „Anprobe“');
    assert.equal(await pg.locator('[data-ds-close]').getAttribute('aria-label'), 'Anprobe schließen');
    const tgt = await pg.locator('[data-ds-close]').boundingBox();
    assert.ok(tgt.width >= 44 && tgt.height >= 44, 'Touch-Ziel ≥ 44 px');
    await pg.waitForTimeout(3200);
    await shot(pg, '5-sheet-390');
    // Fokusfalle: Shift+Tab von der Überschrift springt ans Ende des Sheets
    await pg.keyboard.press('Shift+Tab');
    assert.ok(await pg.evaluate(() => document.querySelector('[data-ds-side]').contains(document.activeElement)), 'Fokus bleibt im Sheet');
    await pg.keyboard.press('Escape');
    await pg.waitForSelector('[data-ds-side][hidden]', { state: 'attached' });
    assert.equal(await pg.evaluate(() => document.activeElement.dataset.dsPack), 'noir.rabenschwinge', 'Fokus zurück auf die Kachel');
    assert.ok(await pg.locator('[data-ds-minibar]').isVisible(), 'schmale Leiste unten');
    assert.ok((await pg.locator('[data-ds-minibar]').innerText()).includes('Anprobe · 5 Änderungen'));
    await pg.click('[data-ds-open]');
    await pg.waitForSelector('[data-ds-side]:not([hidden])');
    await pg.click('[data-ds-close]');
    await pg.waitForSelector('[data-ds-side][hidden]', { state: 'attached' });
    assert.equal(await pg.evaluate(() => document.activeElement.hasAttribute('data-ds-open')), true, 'Fokus zurück auf „Ansehen“');
    // Anprobe bleibt beim Reiterwechsel
    await pg.evaluate(() => { location.hash = '#karte'; });
    await pg.waitForSelector('#panel-designs[hidden]', { state: 'attached' });
    await pg.evaluate(() => { location.hash = '#designs'; });
    await pg.waitForSelector('#panel-designs:not([hidden])');
    assert.ok((await pg.locator('[data-ds-minibar]').innerText()).includes('5 Änderungen'), 'Anprobe bleibt beim Reiterwechsel');
    assert.deepEqual(errors, [], 'keine Konsolenfehler (Handy)');
    await ctx.close();
  }

  // ---------- 7. Weniger Bewegung: keine laufenden Animationen ----------
  {
    const { ctx, pg, errors } = await open(browser, { reduced: true, allowed: true });
    await pg.click('[data-ds-pack="pack.neon-city"]');
    await pg.waitForSelector('[data-ds-stage] .cx-deco[data-cx-id="code.deko.cyber-halo"]');
    await pg.waitForTimeout(400);
    const running = await pg.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running' && a.effect && a.effect.target && a.effect.target.closest && a.effect.target.closest('[data-ds-root]')).length);
    assert.equal(running, 0, 'keine Animationen bei prefers-reduced-motion');
    assert.deepEqual(errors, []);
    await ctx.close();
  }

  // ---------- 8. Nicht angemeldet: Anmeldung und zurück nach /profil#designs ----------
  {
    const init = () => { try { if (!sessionStorage.getItem('test-angemeldet')) localStorage.setItem('test-ohne-sitzung', '1'); else localStorage.removeItem('test-ohne-sitzung'); } catch { /* egal */ } };
    const { ctx, pg, errors } = await open(browser, { init, noWait: true });
    await pg.waitForURL(/\/login\?next=profil$/, { timeout: 10000 });
    assert.deepEqual(JSON.parse(await pg.evaluate(() => sessionStorage.getItem('xyntal-profil-reiter'))).tab, 'designs');
    // angemeldet: login.js führt nach /profil (ohne Hash) – der gemerkte Reiter öffnet sich
    await pg.evaluate(() => sessionStorage.setItem('test-angemeldet', '1'));
    await pg.goto(`${base}/profil`);
    await pg.waitForSelector('[data-ds-pack]', { timeout: 15000 });
    assert.equal(new URL(pg.url()).hash, '#designs');
    assert.equal(await pg.evaluate(() => sessionStorage.getItem('xyntal-profil-reiter')), null, 'Merker verbraucht');
    // Fremdes im Merker wird ignoriert
    await pg.evaluate(() => sessionStorage.setItem('xyntal-profil-reiter', JSON.stringify({ tab: '//evil.com', at: Date.now() })));
    await pg.goto(`${base}/profil`);
    await pg.waitForSelector('#tab-uebersicht[aria-selected="true"]');
    assert.equal(new URL(pg.url()).hash, '', 'kein fremder Hash');
    assert.deepEqual(errors.filter((e) => !/login/.test(e)), []);
    await ctx.close();
  }

  await browser.close();
  console.log('designs-shop: alle Tests bestanden');
})().catch((e) => { console.error(e); process.exit(1); });
