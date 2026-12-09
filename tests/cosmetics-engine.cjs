// Rahmen-Engine (public/cosmetics.js): Testmatrix Rahmen × Area, Avatar-Dekos, Effekte, Namensschilder, Sprechblasen.
// Start: node tests/cosmetics-engine.cjs   (Server: python3 server.py auf Port 4173, oder PORT=… setzen)
// SHOTS=/pfad legt dabei Bildschirmfotos ab (deviceScaleFactor 1).
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const base = `http://localhost:${process.env.PORT || 4173}`;
const shots = process.env.SHOTS;

// cosmetics-code.js/.css sind optional: ein 404 dafür ist kein Fehler
const optional = (url) => /\/cosmetics-code\.(js|css)(\?|$)/.test(url || '');

async function open(browser, reducedMotion) {
  const ctx = await browser.newContext({ viewport: { width: 2640, height: 1200 }, locale: 'de-DE', deviceScaleFactor: 1, reducedMotion });
  // Warteschlange vor der Engine: ein Teil und ein Paket
  await ctx.addInitScript(() => {
    window.XyntalCosmeticsQueue = [
      { kind: 'item', id: 'test.queue.rahmen', packId: null, type: 'frame', name: 'Queue-Rahmen', source: 'code', className: 'cx-test-queue', areas: ['card'], animated: false, price: 'Gestaltungspaket' },
      { kind: 'pack', id: 'test.queue', name: 'Queue-Paket', items: ['test.queue.rahmen'], price: 'Gestaltungspaket' },
    ];
  });
  const pg = await ctx.newPage();
  const errors = [];
  pg.on('pageerror', (e) => errors.push(e.message));
  pg.on('console', (m) => { if (m.type() === 'error' && !optional(m.location().url)) errors.push(m.text()); });
  pg.on('requestfailed', (r) => { if (!optional(r.url())) errors.push(`requestfailed ${r.url()}`); });
  pg.on('response', (r) => { if (r.status() >= 400 && !optional(r.url())) errors.push(`${r.status()} ${r.url()}`); });
  await pg.goto(`${base}/cosmetics-test.html`);
  await pg.waitForSelector('html[data-ready="1"]');
  await pg.evaluate(() => document.fonts.ready);
  await pg.waitForLoadState('networkidle');
  await pg.waitForTimeout(400);
  return { ctx, pg, errors };
}

(async () => {
  const browser = await chromium.launch();
  const { ctx, pg, errors } = await open(browser, 'no-preference');

  // ---- Katalog ----
  const cat = await pg.evaluate(() => {
    const X = window.XyntalCosmetics;
    return { all: X.list().map((i) => [i.id, i.type, i.source, i.price]), packs: X.packs() };
  });
  const re = /^[a-z0-9][a-z0-9.-]{0,47}$/;
  for (const [id] of cat.all) assert.match(id, re, `ID ${id}`);
  for (const p of cat.packs) assert.match(p.id, re);
  for (const pk of ['rabenschwinge', 'dornenrose', 'mondsichel', 'x-siegel']) {
    for (const s of ['deko', 'rahmen', 'schild', 'effekt', 'nachricht']) assert.ok(cat.all.some(([id]) => id === `noir.${pk}.${s}`), `noir.${pk}.${s} fehlt`);
    assert.ok(cat.packs.some((p) => p.id === `noir.${pk}` && p.items.length === 5), `Paket noir.${pk}`);
  }
  assert.ok(cat.all.filter(([, , src]) => src === 'image').every(([, , , price]) => price === 'Gestaltungspaket'), 'Preis überall Gestaltungspaket');
  for (const b of ['nordlicht', 'neon-city', 'glut']) assert.ok(cat.all.some(([id, t, src]) => id === `banner.${b}` && t === 'banner' && src === 'image'), `Bild-Banner banner.${b} fehlt`);
  const codeFrames = cat.all.filter(([, t, src]) => src === 'code' && (t === 'frame' || t === 'messageStyle')).length;
  console.log(`Katalog: ${cat.all.length} Teile (${codeFrames} Code-Rahmen registriert), ${cat.packs.length} Pakete`);

  // Warteschlange abgearbeitet und geleert, registerPack, packId null
  const q = await pg.evaluate(() => {
    const X = window.XyntalCosmetics;
    const before = X.packs().length;
    const okPack = X.registerPack({ id: 'test.direkt', name: 'Direkt', items: ['noir.dornenrose.rahmen', 'BAD ID'], price: 'Gestaltungspaket' });
    const badPack = X.registerPack({ id: '../x', name: 'x', items: [] });
    const p = X.packs().find((x) => x.id === 'test.direkt');
    return {
      item: X.get('test.queue.rahmen')?.packId, hasItem: !!X.get('test.queue.rahmen'), pack: X.packs().some((x) => x.id === 'test.queue'),
      queue: Array.isArray(window.XyntalCosmeticsQueue) && window.XyntalCosmeticsQueue.length === 0,
      okPack, badPack, items: p && p.items.join(','), grew: X.packs().length === before + 1,
      nullPack: X.list().some((i) => i.source === 'code' && i.packId === null),
    };
  });
  assert.deepEqual(q, { item: null, hasItem: true, pack: true, queue: true, okPack: true, badPack: false, items: 'noir.dornenrose.rahmen', grew: true, nullPack: true });

  // unbekannte / ungültige IDs werden still ignoriert
  const ignored = await pg.evaluate(() => {
    const X = window.XyntalCosmetics, d = document.createElement('div');
    d.style.cssText = 'width:200px;height:200px';
    document.body.append(d);
    X.frame(d, 'gibt.es.nicht', 'card');
    X.frame(d, '../../evil', 'card');
    X.deco(d, 'noir.x-siegel.rahmen');
    X.apply(d, { frame: 'NOPE', deco: 'x"y', frames: { card: 'noir.unbekannt' } });
    const n = d.querySelectorAll('[class*="cx-"]').length;
    d.remove();
    return n;
  });
  assert.equal(ignored, 0, 'ungültige IDs erzeugen keine Ebenen');

  // apply(): Rahmen nur auf Flächen aus seinem areas (Kartenrahmen kb-kamon hat nur 'card')
  const byArea = await pg.evaluate(() => {
    const X = window.XyntalCosmetics, mk = (area) => { const d = document.createElement('div'); d.dataset.cx = area; d.style.cssText = 'position:relative;width:240px;height:160px'; document.body.append(d); return d; };
    const id = (d) => { const f = d.querySelector(':scope > .cx-frame'); const r = f ? f.dataset.cxId : null; d.remove(); return r; };
    const card = mk('card'), prof = mk('profile'), page = mk('publicPage'), plate = mk('nameplate');
    X.apply(card, { frame: 'code.rahmen.kb-kamon' });
    X.apply(prof, { frame: 'code.rahmen.kb-kamon' });
    X.apply(page, { frame: 'noir.x-siegel.rahmen', frames: { publicPage: 'code.rahmen.kb-kamon' } });
    X.apply(plate, { frames: { nameplate: 'code.rahmen.kb-kamon' } });
    return { card: id(card), profile: id(prof), page: id(page), plate: id(plate) };
  });
  assert.deepEqual(byArea, { card: 'code.rahmen.kb-kamon', profile: null, page: 'noir.x-siegel.rahmen', plate: null }, 'apply() beachtet areas');

  // ---- Matrix: jede erlaubte Zelle hat eine Rahmen-Ebene, Inhalt bleibt klickbar; Rahmen mit areas nur dort ----
  const all = await pg.evaluate(() => [...document.querySelectorAll('[data-cell]')].map((c) => {
    c.scrollIntoView({ block: 'center', inline: 'center' });
    const layer = c.querySelector(':scope > .cx-frame');
    const it = window.XyntalCosmetics.get(c.dataset.cell);
    const allowed = it.type !== 'frame' || !it.areas.length || it.areas.includes(c.dataset.area);
    const r = c.getBoundingClientRect();
    const content = c.querySelector('[data-test-content]');
    const btn = content.querySelector('button').getBoundingClientRect();
    const hitMid = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    const hitBtn = document.elementFromPoint(btn.left + btn.width / 2, btn.top + btn.height / 2);
    const drawn = layer && (layer.querySelector('.cx-f-nine, .cx-f-fit, .cx-f-c') || layer.classList.contains('cx-frame-code'));
    return {
      id: c.dataset.cell, area: c.dataset.area, mode: layer && layer.dataset.mode, allowed,
      layer: !!layer, drawn: !!drawn, hidden: layer && layer.getAttribute('aria-hidden'), pe: layer && getComputedStyle(layer).pointerEvents,
      mid: !!hitMid && content.contains(hitMid), btn: !!hitBtn && hitBtn.tagName === 'BUTTON',
    };
  }));
  assert.ok(all.length >= 8 * 6 * 2, `Matrix vollständig (${all.length} Zellen)`);
  for (const c of all) if (!c.allowed) assert.ok(!c.layer && c.mid && c.btn, `Rahmen außerhalb seiner areas gezeichnet: ${c.id} auf ${c.area}`);
  assert.ok(all.some((c) => c.id === 'code.rahmen.kb-kamon' && c.area === 'card' && c.layer), 'Kartenrahmen auf der Karte');
  assert.ok(all.some((c) => c.id === 'code.rahmen.kb-kamon' && c.area === 'profile' && !c.layer), 'Kartenrahmen nicht im Profil');
  const cells = all.filter((c) => c.allowed);
  for (const c of cells) {
    const where = `${c.id} auf ${c.area}`;
    assert.ok(c.layer && c.drawn, `Rahmen-Ebene fehlt: ${where}`);
    assert.equal(c.hidden, 'true', `aria-hidden: ${where}`);
    assert.equal(c.pe, 'none', `pointer-events: ${where}`);
    assert.ok(c.mid, `Mitte ist nicht der Inhalt: ${where}`);
    assert.ok(c.btn, `Knopf nicht klickbar: ${where}`);
  }
  const modes = {};
  for (const c of cells) if (c.mode) modes[`${c.area}:${c.mode}`] = (modes[`${c.area}:${c.mode}`] || 0) + 1;
  assert.ok(cells.filter((c) => c.area === 'nameplate' && c.mode).every((c) => c.mode === 'corners'), 'Namensschild-Fläche nutzt corners');
  assert.ok(cells.filter((c) => c.area === 'card' && c.mode).every((c) => c.mode === 'nineSlice' || c.mode === 'fit'), 'Karte nutzt nineSlice/fit');
  console.log('Modi:', JSON.stringify(modes));
  // ein Knopf in der Matrix lässt sich wirklich anklicken
  await pg.locator('[data-cell="noir.x-siegel.rahmen"][data-area="card"] button').first().click({ timeout: 2000 });

  // ---- Avatar-Dekos: 1,57 × Durchmesser, zentriert, nicht bedienbar ----
  const decos = await pg.evaluate(() => [...document.querySelectorAll('[data-avatar]')].map((av) => {
    const box = av.tagName === 'IMG' ? av.nextElementSibling : av.querySelector(':scope > .cx-deco');
    const a = av.getBoundingClientRect(), d = box && box.getBoundingClientRect();
    const art = box && box.querySelector('.cx-deco-art');
    return {
      size: a.width, deco: d ? d.width : 0, dh: d ? d.height : 0,
      dx: d ? Math.abs(d.left + d.width / 2 - (a.left + a.width / 2)) : 99, dy: d ? Math.abs(d.top + d.height / 2 - (a.top + a.height / 2)) : 99,
      ok: !!box && box.classList.contains('cx-deco') && box.getAttribute('aria-hidden') === 'true' && getComputedStyle(box).pointerEvents === 'none',
      anim: art ? art.getAnimations().length : 0, small: box && box.classList.contains('is-small'),
    };
  }));
  assert.ok(decos.length >= 4 * 7, 'alle Avatar-Größen gerendert');
  for (const d of decos) {
    assert.ok(d.ok, `Deko-Ebene bei ${d.size}px`);
    // Bild-Dekos liegen am Profilbild an (DECO_FIT 1,41–1,46), Code-Dekos 1,57
    const f = d.deco / d.size;
    assert.ok(f >= 1.4 && f <= 1.575 && Math.abs(d.deco - d.dh) <= 1, `Deko ${d.deco}px passt nicht zu ${d.size}px (Faktor ${f.toFixed(2)})`);
    assert.ok(d.dx <= 1 && d.dy <= 1, `Deko nicht zentriert bei ${d.size}px`);
    if (d.size < 32) assert.ok(d.small && d.anim === 0, 'unter 32 px vereinfacht, ohne Animation');
    else assert.ok(!d.small, `ab 32 px volle Deko (${d.size})`);
  }
  assert.ok(decos.some((d) => d.size >= 32 && d.anim > 0), 'Noir-Deko atmet');

  // ---- Effekte: höchstens einer läuft ----
  const fx = await pg.evaluate(() => {
    const list = [...document.querySelectorAll('[data-effect] > .cx-effect')];
    return { n: list.length, live: list.filter((e) => e.classList.contains('is-live')).length, radius: list.every((e) => getComputedStyle(e).overflow === 'hidden') };
  });
  assert.ok(fx.n >= 4 && fx.live <= 1 && fx.radius, `Effekte: ${JSON.stringify(fx)}`);
  await pg.locator('#effects').scrollIntoViewIfNeeded();
  await pg.waitForTimeout(300);
  const live = await pg.evaluate(() => document.querySelectorAll('[data-effect] > .cx-effect.is-live').length);
  assert.equal(live, 1, 'genau ein Effekt läuft, wenn Effekte sichtbar sind');

  // ---- Namensschilder und Sprechblasen ----
  const plates = await pg.locator('[data-plate] > .cx-plate[aria-hidden="true"]').count();
  assert.ok(plates >= 8, 'Namensschilder gerendert');
  const bub = await pg.evaluate(() => [...document.querySelectorAll('[data-bubble]')].map((m) => {
    const layer = m.querySelector(':scope > .cx-frame');
    const bg = m.querySelector(':scope > .cx-bubble-bg');
    const span = m.querySelector('span').getBoundingClientRect(), b = bg.getBoundingClientRect();
    const c = getComputedStyle(m).color.match(/\d+(\.\d+)?/g).map(Number);
    const g = getComputedStyle(bg).backgroundColor.match(/\d+(\.\d+)?/g).map(Number);
    return {
      mine: m.classList.contains('is-mine'), mirror: layer.classList.contains('is-mirror'), text: c, bg: g,
      inside: span.left >= b.left - 1 && span.right <= b.right + 1 && span.top >= b.top - 1 && span.bottom <= b.bottom + 1,
    };
  }));
  const lum = ([r, g, b]) => [r, g, b].map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
  for (const b of bub) {
    assert.equal(b.mine, b.mirror, 'eigene Nachricht: Schwanz gespiegelt');
    assert.ok(b.inside, 'Text liegt auf der ruhigen Fläche');
    // schlechtester Fall: Blasen-Fläche über weißem Grund
    const a = b.bg[3] ?? 1, over = b.bg.slice(0, 3).map((v) => v * a + 255 * (1 - a));
    const l1 = lum(b.text), l2 = lum(over);
    const ratio = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
    assert.ok(ratio >= 4.5, `Kontrast ${ratio.toFixed(2)} < 4.5`);
  }

  // ---- Banner (Code-Teile mit render) und Farbthemen ----
  const bt = await pg.evaluate(() => ({
    banners: [...document.querySelectorAll('[data-banner]')].map((b) => {
      const layer = b.querySelector(':scope > .cx-banner');
      return !!layer && layer.getAttribute('aria-hidden') === 'true' && (layer.children.length > 0 || layer.style.backgroundImage !== '');
    }),
    themes: [...document.querySelectorAll('[data-theme]')].map((c) => {
      const it = window.XyntalCosmetics.get(c.dataset.theme);
      const vars = Object.keys(it.vars || {});
      return c.dataset.cxTheme === it.id && vars.every((k) => getComputedStyle(c).getPropertyValue(k).trim() !== '')
        && (!vars.includes('--cx-surface-gradient') || getComputedStyle(c).backgroundImage.includes('gradient'));
    }),
  }));
  if (codeFrames) assert.ok(bt.banners.length >= 1 && bt.themes.length >= 1, 'Code-Banner und -Themen angezeigt');
  assert.ok(bt.banners.every(Boolean), 'jedes Banner hat eine Ebene mit Inhalt');
  assert.ok(bt.themes.every(Boolean), 'Themen setzen ihre Variablen');

  // ---- apply(): Look auf data-cx-Elemente ----
  const applied = await pg.evaluate(() => {
    const X = window.XyntalCosmetics, d = document.createElement('div');
    d.innerHTML = '<div data-cx="card" style="width:260px;height:340px;position:relative"><div data-cx="avatar" style="width:80px;height:80px;border-radius:50%"></div></div>'
      + '<div data-cx="nameplate" style="width:300px;height:50px"></div><div data-cx="message" data-cx-mine="1">Hi</div><div data-cx="profile" style="width:500px;height:260px"></div>';
    document.body.append(d);
    X.apply(d, { deco: 'noir.dornenrose.deko', frame: 'noir.dornenrose.rahmen', plate: 'noir.mondsichel.schild', effect: 'noir.mondsichel.effekt', bubble: 'noir.x-siegel.nachricht',
      frames: { profile: 'noir.x-siegel.rahmen' } }, { static: true });
    const q = (s) => d.querySelector(s);
    const r = {
      card: q('[data-cx="card"] > .cx-frame')?.dataset.cxId, profile: q('[data-cx="profile"] > .cx-frame')?.dataset.cxId,
      deco: !!q('[data-cx="avatar"] .cx-deco'), plate: !!q('[data-cx="nameplate"] .cx-plate'),
      bubble: q('[data-cx="message"]').classList.contains('is-mine'), fxStatic: q('[data-cx="card"] > .cx-effect')?.classList.contains('is-static'),
    };
    X.apply(d, {});
    r.cleared = d.querySelectorAll('.cx-frame, .cx-deco, .cx-plate, .cx-effect, .cx-bubble-bg').length;
    d.remove();
    return r;
  });
  assert.deepEqual(applied, { card: 'noir.dornenrose.rahmen', profile: 'noir.x-siegel.rahmen', deco: true, plate: true, bubble: true, fxStatic: true, cleared: 0 });

  // ---- Ohne Bewegung (look.still): keine Animationen, Effekt ruhig; Gegenprobe ohne still ----
  const still = await pg.evaluate(async () => {
    const X = window.XyntalCosmetics;
    const run = async (look) => {
      const d = document.createElement('div');
      d.innerHTML = '<div data-cx="card" style="width:260px;height:340px;position:relative"><div data-cx="avatar" style="width:80px;height:80px;border-radius:50%"></div>'
        + '<div data-cx="nameplate" style="width:200px;height:50px"></div><div data-cx="banner" style="height:80px"></div></div>';
      document.body.prepend(d);
      d.scrollIntoView();
      X.apply(d, look);
      await new Promise((r) => setTimeout(r, 300));
      const q = (sel) => d.querySelector(sel);
      const r = {
        still: [...d.querySelectorAll('[data-cx]')].every((e) => e.classList.contains('cx-still')),
        fxStatic: !!q('.cx-effect.is-static'), breathe: d.querySelectorAll('.cx-breathe').length,
        running: d.getAnimations({ subtree: true }).filter((a) => a.playState === 'running').length,
      };
      X.apply(d, {});
      r.cleared = d.querySelectorAll('.cx-still').length;
      d.remove();
      return r;
    };
    const base = { deco: 'noir.dornenrose.deko', effect: 'code.effekt.nordlicht', frame: 'code.rahmen.aurora-glow', banner: 'code.banner.glut', frames: { nameplate: 'code.rahmen.glut' } };
    return { on: await run({ ...base, still: true }), off: await run(base), str: await run({ ...base, still: 'true' }) };
  });
  assert.deepEqual(still.on, { still: true, fxStatic: true, breathe: 0, running: 0, cleared: 0 }, `still: ${JSON.stringify(still.on)}`);
  assert.ok(!still.off.still && !still.off.fxStatic && still.off.running > 0, `ohne still läuft etwas: ${JSON.stringify(still.off)}`);
  assert.ok(!still.str.still && still.str.running > 0, 'still nur als true');

  if (shots) {
    await pg.evaluate(() => window.scrollTo(0, 0));
    for (const id of ['matrix-dark', 'matrix-light', 'decos', 'effects', 'plates-dark', 'plates-light', 'bubbles-dark', 'bubbles-light', 'banners', 'themes']) {
      await pg.locator(`#${id}`).screenshot({ path: `${shots}/${id}.png` });
    }
  }
  assert.deepEqual(errors, [], 'keine Konsolenfehler');
  await ctx.close();

  // ---- prefers-reduced-motion: keine laufenden Animationen ----
  const rm = await open(browser, 'reduce');
  await rm.pg.locator('#effects').scrollIntoViewIfNeeded();
  await rm.pg.hover('[data-plate]');
  await rm.pg.waitForTimeout(300);
  const running = await rm.pg.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running').map((a) => a.animationName || a.constructor.name));
  assert.deepEqual(running, [], 'reduced-motion: keine laufenden Animationen');
  assert.deepEqual(rm.errors, [], 'keine Konsolenfehler (reduced-motion)');
  await rm.ctx.close();

  await browser.close();
  console.log('cosmetics-engine: alle Prüfungen bestanden');
})().catch((e) => { console.error(e); process.exit(1); });
