// Aufbau (look.layout) und Overlay (look.overlay) der Seite xyntal.com/name (card-look.js, card-look.css, u.js):
// data-look-layout am Seitenbereich, genau eine Overlay-Ebene, Wechsel ersetzt sie, reduzierte Bewegung = Standbild,
// Ebene blockiert keine Klicks, Baukasten-Seite, Schalter „Effekte aus“ für Besucher, Editor löst die Ebene,
// ältere Seiten ohne layout/overlay unverändert, keine Konsolenfehler.
// Start: PORT=4173 node tests/aussehen-aufbau-ebenen.cjs   (Server: python3 server.py)
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const base = `http://localhost:${process.env.PORT || 4173}`;
const UID = '00000000-0000-0000-0000-000000000001';
const card = { handle: 'nico', name: 'Nico', role: 'Entwicklung', level: 'Fortgeschritten', skills: ['Qt'], pitch: 'Ich baue Dinge', user_id: UID,
  design: {}, profile: { headline: 'Gründer', about: 'Ich baue Xyntal.', offer: 'Erfahrung', seek: 'Ein Team' } };
const kitPage = { v: 2, theme: { preset: 'midnight' }, sections: [
  { id: 'hero0001', type: 'hero', variant: 'split', props: { facts: false, cta: false } },
  { id: 'text0001', type: 'text', props: { title: 'Text', text: 'Hallo' } },
] };

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const open = async ({ look, page, reduced, own, effectsOff, viewport } = {}) => {
    const ctx = await browser.newContext({ viewport: viewport || { width: 1280, height: 900 }, locale: 'de-DE', reducedMotion: reduced ? 'reduce' : 'no-preference' });
    await ctx.addInitScript(([own, off, uid]) => {
      try {
        localStorage.setItem('xyntal-lang', 'de');
        if (off) localStorage.setItem('xyntal-look-effects', 'off');
        if (own) localStorage.setItem('sb-db-auth-token', JSON.stringify({ access_token: 'x', expires_at: Date.now() / 1000 + 3600, user: { id: uid } }));
      } catch { /* */ }
    }, [!!own, !!effectsOff, UID]);
    const pg = await ctx.newPage();
    pg.on('pageerror', (e) => errors.push(e.message));
    pg.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|net::ERR/.test(m.text())) errors.push(m.text()); });
    await pg.route('**/rest/v1/rpc/**', (r) => r.fulfill({ contentType: 'application/json', body: 'null' }));
    await pg.route('**/rest/v1/rpc/get_public_card', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify(page ? { ...card, page } : card) }));
    await pg.route('**/rest/v1/rpc/get_card_look', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify(look || {}) }));
    await pg.goto(`${base}/nico`);
    await pg.waitForSelector(page ? '.pf--kit .xp-page' : '.pf--links .pf-main');
    return { ctx, pg };
  };
  const ov = (pg) => pg.evaluate(() => [...document.querySelectorAll('.lk-ov')].map((e) => {
    const cs = getComputedStyle(e), b = getComputedStyle(e, '::before');
    return { kind: e.dataset.lkOv, parent: e.parentElement.className, hidden: e.getAttribute('aria-hidden'), pe: cs.pointerEvents, z: cs.zIndex,
      pos: cs.position, op: Number(cs.opacity), anim: b.animationName, still: e.classList.contains('is-still') };
  }));

  // ---- 1. Standard-Seite: Aufbau und eine Ebene hinter dem Inhalt ----
  {
    const { ctx, pg } = await open({ look: { layout: 'karte', overlay: 'snow', font: 'serif' } });
    assert.equal(await pg.getAttribute('[data-profile]', 'data-look-layout'), 'karte');
    const cols = await pg.$eval('.pf--links', (e) => getComputedStyle(e).gridTemplateColumns.split(' ').length);
    assert.equal(cols, 1, 'Visitenkarte: eine Spalte');
    const l = await ov(pg);
    assert.equal(l.length, 1, 'genau eine Ebene');
    assert.equal(l[0].kind, 'snow'); assert.equal(l[0].hidden, 'true'); assert.equal(l[0].pe, 'none');
    assert.equal(l[0].pos, 'fixed'); assert.equal(l[0].z, '-1', 'hinter dem Inhalt');
    assert.ok(l[0].op <= 0.6, 'Deckkraft-Obergrenze'); assert.notEqual(l[0].anim, 'none', 'bewegt sich');
    // Klick auf einen Knopf geht durch (Teilen-Knopf liegt über der Ebene)
    const hit = await pg.evaluate(() => {
      const b = document.querySelector('[data-copy-link]'), r = b.getBoundingClientRect();
      return document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)?.closest('[data-copy-link]') === b;
    });
    assert.ok(hit, 'Ebene blockiert keine Klicks');
    // Wechsel ersetzt die Ebene; Aufbau „standard“ und Overlay „none“ entfernen beides
    await pg.evaluate(() => window.XyntalLook.apply(document.querySelector('[data-profile]'), { layout: 'portfolio', overlay: 'rain' }));
    assert.deepEqual((await ov(pg)).map((x) => x.kind), ['rain']);
    assert.equal(await pg.getAttribute('[data-profile]', 'data-look-layout'), 'portfolio');
    await pg.evaluate(() => window.XyntalLook.apply(document.querySelector('[data-profile]'), { layout: 'standard', overlay: 'none' }));
    assert.equal((await ov(pg)).length, 0);
    assert.equal(await pg.getAttribute('[data-profile]', 'data-look-layout'), null);
    // Unbekannte Werte: nichts
    await pg.evaluate(() => window.XyntalLook.apply(document.querySelector('[data-profile]'), { layout: 'x', overlay: 'confetti' }));
    assert.equal((await ov(pg)).length, 0); assert.equal(await pg.getAttribute('[data-profile]', 'data-look-layout'), null);
    // Filmkorn liegt fein darüber, beim Magazin dahinter
    await pg.evaluate(() => window.XyntalLook.apply(document.querySelector('[data-profile]'), { overlay: 'grain' }));
    let g = (await ov(pg))[0];
    assert.equal(g.z, '2'); assert.ok(g.op <= 0.1, 'Filmkorn fein: ' + g.op);
    await pg.evaluate(() => window.XyntalLook.apply(document.querySelector('[data-profile]'), { overlay: 'grain', layout: 'magazin' }));
    g = (await ov(pg))[0];
    assert.equal(g.z, '-1', 'Magazin: nie über dem Text');
    // Tab unsichtbar: pausiert
    await pg.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); });
    assert.equal(await pg.$eval('.lk-ov', (e) => getComputedStyle(e, '::before').animationPlayState), 'paused');
    // Alle Aufbauten und Overlays einmal anwenden (keine Fehler)
    await pg.evaluate(() => {
      const r = document.querySelector('[data-profile]'), L = window.XyntalLook;
      for (const [l] of L.OPTIONS.layout) for (const [o] of L.OPTIONS.overlay) L.apply(r, { layout: l, overlay: o });
    });
    assert.equal((await ov(pg)).length, 1);
    await ctx.close();
  }

  // ---- 2. Reduzierte Bewegung und „Ohne Bewegung“: Standbild ----
  {
    const { ctx, pg } = await open({ look: { overlay: 'fireflies' }, reduced: true });
    const l = await ov(pg);
    assert.equal(l.length, 1); assert.ok(l[0].still); assert.equal(l[0].anim, 'none', 'reduzierte Bewegung: Standbild');
    await ctx.close();
  }
  {
    const { ctx, pg } = await open({ look: { overlay: 'snow', still: true } });
    const l = await ov(pg);
    assert.ok(l[0].still); assert.equal(l[0].anim, 'none', 'still: Standbild');
    await ctx.close();
  }

  // ---- 3. Schalter „Effekte aus“ für Besucher (gilt für alle Profile) ----
  {
    const { ctx, pg } = await open({ look: { overlay: 'stardust' } });
    const btn = pg.locator('.pf-actions [data-lk-fx]');
    assert.equal(await btn.textContent(), 'Effekte aus');
    await btn.click();
    assert.equal((await ov(pg)).length, 0, 'Effekte aus: keine Ebene');
    assert.equal(await pg.locator('[data-lk-fx]').textContent(), 'Effekte an');
    assert.equal(await pg.evaluate(() => localStorage.getItem('xyntal-look-effects')), 'off');
    await pg.locator('[data-lk-fx]').click();
    assert.equal((await ov(pg)).length, 1, 'Effekte an: Ebene wieder da');
    await ctx.close();
  }
  {
    const { ctx, pg } = await open({ look: { overlay: 'stardust' }, effectsOff: true });
    assert.equal((await ov(pg)).length, 0, 'gemerkte Wahl gilt auf anderen Profilen');
    assert.equal(await pg.locator('[data-lk-fx]').textContent(), 'Effekte an');
    await ctx.close();
  }
  // Ohne Overlay kein Schalter; eigene Seite: kein Schalter, Ebene trotz „Effekte aus“
  {
    const { ctx, pg } = await open({ look: { layout: 'karte' } });
    assert.equal(await pg.locator('[data-lk-fx]').count(), 0);
    await ctx.close();
  }
  {
    const { ctx, pg } = await open({ look: { overlay: 'snow' }, own: true, effectsOff: true });
    assert.equal(await pg.locator('[data-lk-fx]').count(), 0, 'eigene Seite: kein Schalter');
    assert.equal((await ov(pg)).length, 1, 'eigene Seite: Ebene sichtbar');
    // Editor (freier Editor über #frei) löst Ebene und Aufbau
    await pg.evaluate(() => window.XyntalLook.apply(document.querySelector('[data-profile]'), { overlay: 'snow', layout: 'karte' }));
    await pg.click('[data-edit-page]');
    await pg.waitForFunction(() => !document.querySelector('.lk-ov'));
    assert.equal(await pg.getAttribute('[data-profile]', 'data-look-layout'), null, 'Editor: kein Aufbau');
    await ctx.close();
  }

  // ---- 4. Baukasten-Seite: Ebene in der Seitenfläche, unter dem Inhalt ----
  {
    const { ctx, pg } = await open({ look: { layout: 'buehne', overlay: 'snow' }, page: kitPage });
    const l = await ov(pg);
    assert.equal(l.length, 1);
    assert.ok(l[0].parent.split(' ').includes('xp-page'), 'in der Seitenfläche');
    assert.equal(l[0].pos, 'absolute');
    const z = await pg.$eval('.xp-s-hero .xp-in', (e) => getComputedStyle(e).zIndex);
    assert.ok(Number(z) > Number(l[0].z), 'Inhalt über der Ebene');
    const hero = await pg.$eval('.xp-s-hero', (e) => e.getBoundingClientRect().height);
    assert.ok(hero >= 700, 'Bühne: großer Kopfbereich: ' + hero);
    assert.equal(await pg.locator('.pf-actions--kit [data-lk-fx]').count(), 1, 'Schalter in der Aktionsleiste');
    await ctx.close();
  }

  // ---- 5. Ältere Seite ohne layout/overlay: unverändert ----
  {
    const { ctx, pg } = await open({ look: { font: 'serif' } });
    assert.equal(await pg.getAttribute('[data-profile]', 'data-look-layout'), null);
    assert.equal((await ov(pg)).length, 0);
    assert.equal(await pg.locator('[data-lk-fx]').count(), 0);
    const cols = await pg.$eval('.pf--links', (e) => getComputedStyle(e).gridTemplateColumns.split(' ').length);
    assert.equal(cols, 2, 'Standard-Seite: zwei Spalten am Desktop');
    await ctx.close();
  }

  // ---- 6. Freie Fläche: Aufbau wirkungslos ----
  {
    const custom = { items: [{ id: 't1', type: 'text', text: 'Frei', x: 20, y: 20, w: 300, h: 60 }] };
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: 'de-DE' });
    const pg = await ctx.newPage();
    pg.on('pageerror', (e) => errors.push(e.message));
    await pg.route('**/rest/v1/rpc/**', (r) => r.fulfill({ contentType: 'application/json', body: 'null' }));
    await pg.route('**/rest/v1/rpc/get_public_card', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ ...card, page: custom }) }));
    await pg.route('**/rest/v1/rpc/get_card_look', (r) => r.fulfill({ contentType: 'application/json', body: '{"layout":"karte"}' }));
    await pg.goto(`${base}/nico`);
    await pg.waitForSelector('.pf--custom');
    assert.equal(await pg.getAttribute('[data-profile]', 'data-look-layout'), 'karte');
    const box = () => pg.$eval('.pf--custom', (e) => { const cs = getComputedStyle(e); return [cs.maxWidth, cs.gridTemplateColumns, e.getBoundingClientRect().width]; });
    const withLayout = await box();
    await pg.evaluate(() => delete document.querySelector('[data-profile]').dataset.lookLayout);
    assert.deepEqual(withLayout, await box(), 'freie Fläche: Aufbau wirkungslos');
    await ctx.close();
  }

  await browser.close();
  assert.deepEqual(errors, [], 'keine Konsolenfehler');
  console.log('aussehen-aufbau-ebenen: alle Tests bestanden');
})().catch((e) => { console.error(e); process.exit(1); });
