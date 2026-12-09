// Kombinations-Matrix der Profil-Designs auf der echten Xyntal-Karte (public/cosmetics-matrix.html):
// jeder Kartenrahmen mit jeder Avatar-Deko, dazu Effekte, Kartenthemen, Banner und Namensschilder reihum,
// und jeder Effekt mit jedem Kartenthema. Geprüft wird je Karte:
//   1. Rahmen: liegt außen im Streifen, ragt nicht in Nachbarflächen (höchstens Streifen + 2 px), Ornamente
//      überdecken keinen Inhalt der Karte
//   2. Avatar-Deko: überdeckt Name, Rolle und Abzeichen nicht und wird nicht abgeschnitten
//   3. Namensschild: Name und Rolle stehen nicht auf dem Motiv
//   4. Effekt: bleibt in der Karte, fängt keine Klicks
//   5. Ebenen: feste z-Stufen (--cx-z-*), jede Ebene mit eigenem Stacking Context
// Dazu: Keyframes der Designs nur mit transform/opacity, weniger Bewegung = keine laufenden Animationen,
// Handy (390 px) ohne waagrechtes Scrollen, keine Konsolenfehler.
// Start: node tests/cosmetics-matrix.cjs (Server: python3 server.py, Port 4173). FULL=1 = alle Paare (lange).
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const base = `http://localhost:${process.env.PORT || 4173}`;
const BATCH = 24;

function pairs(L, full) {
  const combos = [];
  const pick = (arr, i) => (arr.length ? arr[i % arr.length] : '-');
  const frames = L.frame, decos = L.avatarDecoration;
  let i = 0;
  // Rahmen × Deko vollständig (FULL) bzw. jeder Rahmen mit drei Dekos und jede Deko mit drei Rahmen
  if (full) for (const f of frames) for (const d of decos) { combos.push([d, f, pick(L.profileEffect, i), pick(L.theme, i * 3), pick(L.banner, i * 5), pick(L.nameplate, i * 7)]); i++; }
  else {
    frames.forEach((f, k) => { for (let j = 0; j < 3; j++) { combos.push([pick(decos, k * 3 + j), f, pick(L.profileEffect, i), pick(L.theme, i * 3), pick(L.banner, i * 5), pick(L.nameplate, i * 7)]); i++; } });
    decos.forEach((d, k) => { for (let j = 0; j < 3; j++) { combos.push([d, pick(frames, k * 5 + j * 7), pick(L.profileEffect, i), pick(L.theme, i * 2), pick(L.banner, i * 3), pick(L.nameplate, i)]); i++; } });
  }
  // Effekt × Kartenthema vollständig, jeweils mit Namensschild
  for (const e of L.profileEffect) for (const t of L.theme) { combos.push([pick(decos, i), '-', e, t, pick(L.banner, i), pick(L.nameplate, i)]); i++; }
  // Jedes Namensschild und jedes Banner allein mit Rahmen und Deko
  L.nameplate.forEach((p, k) => combos.push([pick(decos, k), pick(frames, k), '-', '-', '-', p]));
  L.banner.forEach((b, k) => combos.push([pick(decos, k + 2), pick(frames, k + 3), '-', pick(L.theme, k), b, '-']));
  return combos;
}

// Läuft im Browser: prüft alle Karten der Seite, gibt Fehler als Text zurück
function check() {
  const out = [];
  const R = (el) => el.getBoundingClientRect();
  // Sichtbarer Teil: Rechteck, beschnitten von Vorfahren mit overflow ≠ visible (bis zur Karte)
  const vis = (el, stop) => {
    const r = R(el);
    let o = { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
    for (let p = el.parentElement; p && p !== stop; p = p.parentElement) {
      if (getComputedStyle(p).overflow === 'visible') continue;
      const q = R(p);
      o = { left: Math.max(o.left, q.left), top: Math.max(o.top, q.top), right: Math.min(o.right, q.right), bottom: Math.min(o.bottom, q.bottom) };
    }
    o.width = o.right - o.left; o.height = o.bottom - o.top;
    return o;
  };
  const hit = (a, b, pad = 0) => a.left < b.right - pad && a.right > b.left + pad && a.top < b.bottom - pad && a.bottom > b.top + pad;
  const area = (r) => Math.max(0, r.width) * Math.max(0, r.height);
  const z = (el) => getComputedStyle(el).zIndex;
  const css = getComputedStyle(document.documentElement);
  const Z = { frame: css.getPropertyValue('--cx-z-frame').trim(), deco: css.getPropertyValue('--cx-z-deco').trim(), effect: css.getPropertyValue('--cx-z-effect').trim(), banner: css.getPropertyValue('--cx-z-banner').trim() };
  for (const cell of document.querySelectorAll('[data-cxm]')) {
    const tag = cell.querySelector('p').textContent;
    const card = cell.querySelector('[data-cx="card"]');
    const cr = R(card);
    const bad = (msg) => out.push(`${tag}: ${msg}`);
    // Inhalt der Karte: Texte, Knöpfe, Links, Abzeichen (ohne Banner und Design-Ebenen)
    const content = [...card.querySelectorAll('.mc-name, .mc-role, .mc-medals li, .mc-badges > *, .mc-blocks > *, .mc-foot a, .mc-foot button, .mc-site')]
      .filter((el) => !el.closest('.cx-frame, .cx-deco, .cx-effect, .cx-plate, .cx-banner') && area(R(el)) > 0);
    // 1. Rahmen
    const fr = card.querySelector(':scope > .cx-frame');
    if (fr) {
      const cs = getComputedStyle(card);
      // Streifen in CSS-Pixeln; die Karte kann skaliert sein (Neigung) – in Bildschirm-Pixel umrechnen
      const k = card.offsetWidth ? cr.width / card.offsetWidth : 1;
      const o = ['t', 'r', 'b', 'l'].map((x) => (parseFloat(cs.getPropertyValue(`--cx-o-${x}`)) || 0) * k);
      const lim = { left: cr.left - o[3] - 2.5, top: cr.top - o[0] - 2.5, right: cr.right + o[1] + 2.5, bottom: cr.bottom + o[2] + 2.5 };
      for (const el of [fr, ...fr.querySelectorAll('*')]) {
        const r = vis(el, card);
        if (!area(r) || getComputedStyle(el).display === 'none' || getComputedStyle(el).visibility === 'hidden') continue;
        if (r.left < lim.left || r.top < lim.top || r.right > lim.right || r.bottom > lim.bottom) { bad(`Rahmen ragt über den Streifen hinaus (${el.className.baseVal ?? el.className})`); break; }
      }
      // Ornamente (kleine Teile) dürfen keinen Inhalt überdecken; die Ringe selbst liegen außen um die Karte
      for (const el of fr.querySelectorAll('*')) {
        const r = vis(el, card);
        if (r.width <= 0 || r.height <= 0 || area(r) > area(cr) * 0.3 || getComputedStyle(el).display === 'none') continue;
        // Abzeichen oben liegen seit #467 ÜBER dem Rahmen (z-index), ein Ornament darunter verdeckt sie nicht
        const c = content.find((n) => hit(r, R(n), 1) && !(n.closest('.mc-badges, .mc-cover') && z(n.closest('.mc-badges') || n) > Z.frame));
        if (c) { bad(`Rahmen-Ornament überdeckt ${c.className || c.tagName}`); break; }
      }
      if (fr.classList.contains('cx-frame-code') && !(R(fr).left <= cr.left && R(fr).right >= cr.right)) bad('Code-Rahmen liegt nicht außen um die Karte');
      if (z(fr) !== Z.frame) bad(`Rahmen z-index ${z(fr)} statt ${Z.frame}`);
    }
    // 2. Avatar-Deko
    const deco = card.querySelector('.cx-deco');
    if (deco) {
      const r = R(deco);
      // Der sichtbare Ring füllt nicht die ganze Box: Mitte des Rands (Deko-Radius 0,9) zählt
      const s = Math.min(r.width, r.height) * 0.05;
      const inner = { left: r.left + s, right: r.right - s, top: r.top + s, bottom: r.bottom - s };
      for (const n of card.querySelectorAll('.mc-name, .mc-role, .mc-medals, .mc-badges')) if (area(R(n)) && hit(inner, R(n), 1)) bad(`Avatar-Deko überdeckt ${n.className}`);
      const clipped = !fr && getComputedStyle(card).overflow !== 'visible' && (inner.left < cr.left - 0.5 || inner.top < cr.top - 0.5 || inner.right > cr.right + 0.5);
      if (clipped) bad('Avatar-Deko wird vom Kartenrand abgeschnitten');
      if (z(deco) !== Z.deco) bad(`Deko z-index ${z(deco)} statt ${Z.deco}`);
      if (getComputedStyle(deco).isolation !== 'isolate') bad('Deko ohne eigenen Stacking Context');
    }
    // 3. Namensschild
    const id = card.querySelector('.mc-id.cx-has-plate');
    if (id) {
      const cs = getComputedStyle(id);
      const strip = parseFloat(cs.getPropertyValue('--cx-plate-s')) || 0;
      const right = R(id).right - strip;
      for (const n of id.querySelectorAll('.mc-name, .mc-role')) if (R(n).right > right + 1) bad(`${n.className} steht auf dem Namensschild-Motiv`);
      const pl = id.querySelector('.cx-plate');
      if (pl && z(pl) !== Z.banner) bad(`Namensschild z-index ${z(pl)} statt ${Z.banner}`);
    }
    // 4. Effekt
    const fx = card.querySelector(':scope > .cx-effect');
    if (fx) {
      const r = R(fx);
      if (r.left < cr.left - 1 || r.right > cr.right + 1 || r.top < cr.top - 1 || r.bottom > cr.bottom + 1) bad('Effekt ragt aus der Karte');
      if (getComputedStyle(fx).pointerEvents !== 'none') bad('Effekt fängt Klicks');
      if (z(fx) !== Z.effect) bad(`Effekt z-index ${z(fx)} statt ${Z.effect}`);
    }
    // 5. Banner
    const bn = card.querySelector('.cx-banner');
    if (bn && z(bn) !== Z.banner) bad(`Banner z-index ${z(bn)} statt ${Z.banner}`);
    // Klickbar bleibt alles: an der Mitte jedes Links/Knopfs liegt der Link selbst
    for (const a of card.querySelectorAll('.mc-foot a, .mc-foot button')) {
      const r = R(a);
      const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      if (top && !a.contains(top)) { bad(`Knopf verdeckt von ${top.className}`); break; }
    }
  }
  return out;
}

// Keyframes der Designs: nur transform und opacity (plus Hilfseigenschaften ohne Layout)
function keyframeProps() {
  const bad = [];
  for (const sheet of document.styleSheets) {
    let rules;
    try { rules = sheet.cssRules; } catch { continue; }
    if (!/cosmetics|card-cosmetics/.test(sheet.href || '')) continue;
    for (const r of rules) {
      if (r.type !== CSSRule.KEYFRAMES_RULE || !/^cx-/.test(r.name)) continue;
      for (const k of r.cssRules) for (let i = 0; i < k.style.length; i++) {
        const p = k.style[i];
        if (!/^(transform|opacity|offset|animation-timing-function|translate|rotate|scale)$/.test(p)) bad.push(`${r.name}: ${p}`);
      }
    }
  }
  return [...new Set(bad)];
}

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const page = async (opts = {}) => {
    const ctx = await browser.newContext({ viewport: { width: opts.width || 1600, height: 1000 }, deviceScaleFactor: 1, reducedMotion: opts.reduced ? 'reduce' : 'no-preference' });
    const pg = await ctx.newPage();
    pg.on('pageerror', (e) => errors.push(e.message));
    pg.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    return { ctx, pg };
  };
  const { ctx, pg } = await page();
  await pg.goto(`${base}/cosmetics-matrix.html`);
  await pg.waitForFunction(() => document.documentElement.dataset.cxmReady === '1');
  await pg.evaluate(() => window.XyntalCardCosmetics.load());
  const L = await pg.evaluate(() => {
    const X = window.XyntalCosmetics;
    const by = (t) => X.list(t).filter((it) => t !== 'frame' || !it.areas.length || it.areas.includes('card')).map((it) => it.id);
    return { frame: by('frame'), avatarDecoration: by('avatarDecoration'), profileEffect: by('profileEffect'), theme: by('theme'), banner: by('banner'), nameplate: by('nameplate') };
  });
  const kf = await pg.evaluate(keyframeProps);
  await ctx.close();
  const combos = pairs(L, !!process.env.FULL);
  console.log(`Katalog: ${Object.entries(L).map(([k, v]) => `${k} ${v.length}`).join(', ')} – ${combos.length} Kombinationen`);
  const problems = [];
  for (const width of [1600, 390]) {
    for (let i = 0; i < combos.length; i += BATCH) {
      const { ctx: c, pg: p } = await page({ width });
      const q = combos.slice(i, i + BATCH).map((x) => x.join(',')).join(';');
      await p.goto(`${base}/cosmetics-matrix.html?c=${encodeURIComponent(q)}${width < 600 ? '&mobil=1' : ''}`);
      await p.waitForFunction(() => document.documentElement.dataset.cxmReady === '1');
      await p.waitForTimeout(250);
      problems.push(...(await p.evaluate(check)).map((m) => `[${width}] ${m}`));
      if (width < 600) {
        const sw = await p.evaluate(() => {
          const over = [...document.querySelectorAll('body *')].filter((el) => el.getBoundingClientRect().right > innerWidth + 1)
            .map((el) => `${el.closest('[data-cxm]') ? el.closest('[data-cxm]').querySelector('p').textContent.split(' · ').filter((x) => x !== '-').join('+') : ''} → ${el.className.baseVal ?? el.className}`);
          return { px: document.scrollingElement.scrollWidth - innerWidth, over: over.slice(0, 3) };
        });
        if (sw.px > 1) problems.push(`[390] Seite scrollt waagrecht um ${sw.px}px: ${sw.over.join(' | ')}`);
      }
      await c.close();
    }
  }
  // Weniger Bewegung und „Ohne Bewegung“: keine laufenden Animationen in den Design-Ebenen
  for (const mode of ['reduced', 'still']) {
    const { ctx: c, pg: p } = await page({ reduced: mode === 'reduced' });
    const q = combos.slice(0, BATCH).map((x) => x.join(',')).join(';');
    await p.goto(`${base}/cosmetics-matrix.html?c=${encodeURIComponent(q)}${mode === 'still' ? '&still=1' : ''}`);
    await p.waitForFunction(() => document.documentElement.dataset.cxmReady === '1');
    await p.waitForTimeout(300);
    const running = await p.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running' && a.effect && a.effect.target
      && a.effect.target.closest && a.effect.target.closest('.cx-frame, .cx-deco, .cx-effect, .cx-plate, .cx-banner')).length);
    if (running) problems.push(`[${mode}] ${running} Animationen laufen trotz ${mode === 'still' ? '„Ohne Bewegung“' : 'weniger Bewegung'}`);
    await c.close();
  }
  await browser.close();
  if (kf.length) problems.push(...kf.map((k) => `Keyframes mit Layout-/Farb-Eigenschaft: ${k}`));
  if (errors.length) problems.push(...[...new Set(errors)].map((e) => `Konsole: ${e}`));
  const uniq = [...new Set(problems)];
  if (uniq.length) {
    console.log(uniq.slice(0, +(process.env.SHOW || 120)).join('\n'));
    if (uniq.length > +(process.env.SHOW || 120)) console.log(`… und ${uniq.length - 120} weitere`);
  }
  assert.equal(uniq.length, 0, `${uniq.length} Probleme in der Kombinations-Matrix`);
  console.log('cosmetics-matrix: alle Kombinationen sauber');
})().catch((e) => { console.error(e.message); process.exit(1); });
