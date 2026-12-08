// Cosmetics – Code-Teile (public/cosmetics-code.js + .css) gegen einen minimalen XyntalCosmetics-Stub.
// Start: node tests/cosmetics-code.cjs   (kein Server nötig, die Dateien werden direkt eingebunden)
// SHOTS=/pfad legt dabei Bildschirmfotos aller Teile ab.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const root = path.join(__dirname, '..', 'public');
const JS = fs.readFileSync(path.join(root, 'cosmetics-code.js'), 'utf8');
const CSS = fs.readFileSync(path.join(root, 'cosmetics-code.css'), 'utf8');
const shots = process.env.SHOTS;
if (shots) fs.mkdirSync(shots, { recursive: true });

const IDS = {
  avatarDecoration: ['code.deko.orbit', 'code.deko.sternenkrone', 'code.deko.flammenring', 'code.deko.cyber-halo', 'code.deko.kirschbluete', 'code.deko.goldlorbeer', 'code.deko.aurora-ring', 'code.deko.schiefer', 'code.deko.papier', 'code.deko.goldader', 'code.deko.tiefsee',
    'code.deko.kb-bluetenkranz', 'code.deko.kb-zweig', 'code.deko.kb-gluehen', 'code.deko.kb-orbit'],
  frame: ['code.rahmen.aurora-glow', 'code.rahmen.gold-filigran', 'code.rahmen.neon-circuit', 'code.rahmen.prisma', 'code.rahmen.magma', 'code.rahmen.8-bit', 'code.rahmen.nordlicht', 'code.rahmen.neon-city', 'code.rahmen.glut', 'code.rahmen.schiefer', 'code.rahmen.papier', 'code.rahmen.kirschbluete', 'code.rahmen.goldader', 'code.rahmen.tiefsee',
    'code.rahmen.kb-goldfaden', 'code.rahmen.kb-girlande', 'code.rahmen.kb-eckzweige', 'code.rahmen.kb-kamon', 'code.rahmen.kb-bluetenkette', 'code.rahmen.kb-leuchtrahmen'],
  profileEffect: ['code.effekt.aurora-welle', 'code.effekt.sternenregen', 'code.effekt.glitch-scan', 'code.effekt.goldstaub', 'code.effekt.nordlicht', 'code.effekt.neon-city', 'code.effekt.glut', 'code.effekt.schiefer', 'code.effekt.papier', 'code.effekt.kirschbluete', 'code.effekt.goldader', 'code.effekt.tiefsee'],
  banner: ['code.banner.aurora', 'code.banner.nordlicht', 'code.banner.neon-city', 'code.banner.glut', 'code.banner.schiefer', 'code.banner.papier', 'code.banner.kirschbluete', 'code.banner.goldader', 'code.banner.tiefsee'],
  theme: ['theme.aurora', 'theme.nordlicht', 'theme.neon-city', 'theme.glut', 'theme.schiefer', 'theme.papier', 'theme.kirschbluete', 'theme.goldader', 'theme.tiefsee'],
};
const PACKS = ['pack.aurora', 'pack.nordlicht', 'pack.neon-city', 'pack.glut', 'pack.schiefer', 'pack.papier', 'pack.kirschbluete', 'pack.goldader', 'pack.tiefsee'];
const SURFACES = [
  { name: 'karte', area: 'card', w: 260, h: 320, r: 22 },
  { name: 'profil', area: 'profile', w: 720, h: 240, r: 24 },
  { name: 'namensschild', area: 'nameplate', w: 360, h: 48, r: 14 },
  { name: 'nachricht', area: 'message', w: 220, h: 56, r: 18 },
];
// Kirschblüte-Erweiterung: Kartenrahmen nur für die Karte, das Paket hat 10 Teile mehr
const KB_FRAMES = IDS.frame.filter((id) => /\.kb-/.test(id));
const KB_EXTRA = [...KB_FRAMES, ...IDS.avatarDecoration.filter((id) => /\.kb-/.test(id))];

const stub = `window.XyntalCosmetics = { items: [], packs: [],
  register(item) { this.items.push(item); }, registerPack(pack) { this.packs.push(pack); } };`;
const page0 = `<!doctype html><html lang="de"><head><meta charset="utf-8"><style>
  body { margin: 0; padding: 24px; background: #07060F; color: #F5F3FF; font: 14px system-ui, sans-serif; }
  .row { display: flex; flex-wrap: wrap; gap: 36px; align-items: flex-start; margin-bottom: 28px; padding: 28px; }
  .cell { display: flex; flex-direction: column; gap: 8px; align-items: center; }
  .label { font-size: 12px; color: #B9B3D9; }
  .av { position: relative; border-radius: 50%; background: radial-gradient(circle at 35% 30%, #5A4BC4, #1C1A5A 70%); }
  .deko { position: absolute; pointer-events: none; }
  .surf { position: relative; box-sizing: border-box; background: #151228; }
  .surf > .txt { position: absolute; left: 16px; top: 50%; transform: translateY(-50%); }
  .fxcard { position: relative; width: 300px; height: 420px; border-radius: 22px; overflow: hidden; background: #151228; border: 1px solid #3A2C6B; }
  .bn { position: relative; width: 400px; height: 170px; border-radius: 16px; overflow: hidden; }
</style></head><body></body></html>`;

async function setup(browser, opts = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 }, reducedMotion: opts.reduced ? 'reduce' : 'no-preference' });
  const pg = await ctx.newPage();
  const errors = [];
  pg.on('pageerror', (e) => errors.push(e.message));
  pg.on('request', (r) => { if (!r.url().startsWith('data:') && r.url() !== 'about:blank') errors.push('externe Anfrage: ' + r.url()); });
  await pg.setContent(page0);
  await pg.addStyleTag({ content: CSS });
  if (!opts.noStub) await pg.addScriptTag({ content: stub });
  await pg.addScriptTag({ content: JS });
  return { ctx, pg, errors };
}

// Setzt Dekos, Rahmen, Effekte und Banner in die Seite; gibt die Anzahl gerenderter Teile zurück.
const mountAll = (pg, opts) => pg.evaluate(({ surfaces, reduced, sizes }) => {
  const C = window.XyntalCosmetics;
  const by = (t) => C.items.filter((i) => i.type === t);
  const body = document.body;
  body.textContent = '';
  const row = (title) => { const h = document.createElement('div'); h.className = 'label'; h.textContent = title; body.appendChild(h); const r = document.createElement('div'); r.className = 'row'; body.appendChild(r); return r; };
  const cell = (r, label) => { const c = document.createElement('div'); c.className = 'cell'; const l = document.createElement('span'); l.className = 'label'; l.textContent = label; c.appendChild(l); r.appendChild(c); return c; };
  by('avatarDecoration').forEach((it) => {
    const r = row(it.name); r.dataset.shot = 'deko-' + it.id.split('.').pop();
    sizes.forEach((size) => {
      const c = cell(r, size + ' px');
      const av = document.createElement('div'); av.className = 'av'; av.style.width = av.style.height = size + 'px'; av.style.margin = Math.round(size * 0.3) + 'px';
      const d = document.createElement('div'); d.className = 'deko'; d.dataset.id = it.id; d.dataset.size = size;
      const ds = size * 1.57; d.style.width = d.style.height = ds + 'px'; d.style.left = d.style.top = ((size - ds) / 2) + 'px';
      d.innerHTML = it.render({ size, reduced, small: size < 32 });
      av.appendChild(d); c.insertBefore(av, c.firstChild);
    });
  });
  by('frame').forEach((it) => {
    const r = row(it.name); r.dataset.shot = 'rahmen-' + it.id.split('.').pop();
    surfaces.filter((s) => it.areas.includes(s.area)).forEach((s) => {
      const c = cell(r, s.name);
      const sf = document.createElement('div'); sf.className = 'surf'; sf.dataset.frame = it.id; sf.dataset.surface = s.name;
      Object.assign(sf.style, { width: s.w + 'px', height: s.h + 'px', borderRadius: s.r + 'px', overflow: 'auto', background: '#123456' });
      const t = document.createElement('span'); t.className = 'txt'; t.textContent = 'Nico'; sf.appendChild(t);
      const ov = document.createElement('div'); ov.className = 'cx-frame-code ' + it.className; sf.appendChild(ov);
      if (typeof it.render === 'function') ov.insertAdjacentHTML('beforeend', it.render({ area: s.area, reduced }));
      c.insertBefore(sf, c.firstChild);
    });
  });
  const fr = row('Effekte'); fr.dataset.shot = 'effekte';
  by('profileEffect').forEach((it) => {
    const c = cell(fr, it.name);
    const card = document.createElement('div'); card.className = 'fxcard'; card.dataset.fx = it.id;
    card.innerHTML = it.render({ size: 300, reduced, small: false });
    c.insertBefore(card, c.firstChild);
  });
  const br = row('Banner'); br.dataset.shot = 'banner';
  by('banner').forEach((it) => {
    const c = cell(br, it.name);
    const b = document.createElement('div'); b.className = 'bn'; b.dataset.banner = it.id;
    b.innerHTML = it.render({ size: 400, reduced, small: false });
    c.insertBefore(b, c.firstChild);
  });
  const tr = row('Themes'); tr.dataset.shot = 'themes';
  by('theme').forEach((it) => {
    const c = cell(tr, it.name);
    const t = document.createElement('div');
    Object.entries(it.vars).forEach(([k, v]) => t.style.setProperty(k, v));
    Object.assign(t.style, { width: '220px', padding: '16px', borderRadius: '18px', background: 'var(--cx-surface-gradient), var(--cx-surface)', border: '1px solid var(--cx-accent)', boxShadow: '0 0 0 8px var(--cx-bg)' });
    const n = document.createElement('div'); n.textContent = 'Nico';
    Object.assign(n.style, { font: '700 30px system-ui', backgroundImage: 'var(--cx-name-shimmer)', backgroundSize: '200% 100%', webkitBackgroundClip: 'text', backgroundClip: 'text', color: 'transparent' });
    const a = document.createElement('div'); a.textContent = 'Connecten';
    Object.assign(a.style, { marginTop: '10px', padding: '10px', borderRadius: '12px', textAlign: 'center', background: 'linear-gradient(120deg, var(--cx-accent), var(--cx-accent2))', fontWeight: '700' });
    t.append(n, a); c.insertBefore(t, c.firstChild);
  });
  return document.querySelectorAll('[data-id],[data-frame],[data-fx],[data-banner]').length;
}, { surfaces: SURFACES, reduced: !!(opts && opts.reduced), sizes: [24, 96, 168] });


(async () => {
  const browser = await chromium.launch();

  // ---- Registrierung über die Engine ----
  const { ctx, pg, errors } = await setup(browser);
  const reg = await pg.evaluate(() => ({
    items: window.XyntalCosmetics.items.map((i) => ({ id: i.id, type: i.type, source: i.source, areas: i.areas, animated: i.animated, price: i.price, packId: i.packId, name: i.name,
      hasRender: typeof i.render === 'function', className: i.className || null, vars: i.vars || null })),
    packs: window.XyntalCosmetics.packs,
    queue: window.XyntalCosmeticsQueue,
  }));
  const ids = reg.items.map((i) => i.id);
  assert.equal(new Set(ids).size, ids.length, 'IDs eindeutig');
  for (const [type, list] of Object.entries(IDS)) {
    assert.deepEqual(reg.items.filter((i) => i.type === type).map((i) => i.id).sort(), [...list].sort(), 'alle ' + type + '-Teile registriert');
  }
  assert.equal(ids.length, Object.values(IDS).flat().length, 'keine unerwarteten Teile');
  assert.equal(reg.queue, undefined, 'mit Engine keine Warteschlange');
  for (const it of reg.items) {
    assert.equal(it.source, 'code', it.id + ' source');
    assert.equal(it.price, 'Gestaltungspaket', it.id + ' Preis');
    assert.equal(typeof it.animated, 'boolean', it.id + ' animated');
    assert.ok(Array.isArray(it.areas) && it.areas.length > 0, it.id + ' areas');
    assert.ok(it.name && typeof it.name === 'string', it.id + ' Name');
    if (['avatarDecoration', 'profileEffect', 'banner'].includes(it.type)) assert.ok(it.hasRender, it.id + ' render');
    if (it.type === 'frame') {
      assert.match(it.className, /^cx-c-f-[a-z0-9-]+$/, it.id + ' Rahmen-Klasse');
      if (KB_FRAMES.includes(it.id)) {
        assert.deepEqual(it.areas, ['card'], it.id + ' nur Karte');
        assert.ok(it.hasRender, it.id + ' render (Ornamente)');
      } else assert.deepEqual([...it.areas].sort(), ['banner', 'card', 'message', 'nameplate', 'profile', 'publicPage'], it.id + ' auf allen Flächen');
    }
    if (it.type === 'theme') {
      for (const k of ['--cx-bg', '--cx-surface', '--cx-accent', '--cx-accent2', '--cx-name-shimmer']) assert.ok(it.vars[k], it.id + ' ' + k);
      assert.match(it.vars['--cx-name-shimmer'], /^linear-gradient\(/);
    }
  }
  assert.deepEqual(reg.packs.map((p) => p.id).sort(), [...PACKS].sort(), 'alle Pakete');
  for (const p of reg.packs) {
    assert.equal(p.price, 'Gestaltungspaket');
    for (const id of p.items) assert.ok(ids.includes(id), p.id + ' verweist auf registriertes Teil ' + id);
    const base = p.items.filter((id) => !KB_EXTRA.includes(id));
    assert.equal(base.length, 5, p.id + ' hat 5 Grundteile');
    if (p.id === 'pack.kirschbluete') assert.deepEqual([...p.items.slice(5)].sort(), [...KB_EXTRA].sort(), 'Kirschblüte enthält alle 10 neuen Teile');
    else assert.equal(p.items.length, 5, p.id + ' hat 5 Teile');
    assert.deepEqual(base.map((id) => reg.items.find((i) => i.id === id).type).sort(), ['avatarDecoration', 'banner', 'frame', 'profileEffect', 'theme'], p.id + ' je ein Teil pro Typ');
    for (const id of p.items) assert.equal(reg.items.find((i) => i.id === id).packId, p.id, id + ' packId');
  }
  assert.ok(!reg.packs.some((p) => p.items.some((id) => /^banner\./.test(id))), 'keine Bild-Banner mehr');

  // ---- Markup: wohlgeformt, aria-hidden, ohne Skript/Handler/externe Quellen, bei 24/96/168 px ----
  const markup = await pg.evaluate(() => {
    const out = [];
    const check = (id, html, size) => {
      const doc = new DOMParser().parseFromString('<root>' + html + '</root>', 'application/xml');
      const err = doc.querySelector('parsererror');
      const first = doc.documentElement.firstElementChild;
      out.push({ id, size, wellFormed: !err, rootHidden: !!first && first.getAttribute('aria-hidden') === 'true',
        script: /<script|\son[a-z]+=|javascript:/i.test(html), external: /(https?:)?\/\/|url\((?!#)/i.test(html), len: html.length, elements: doc.getElementsByTagName('*').length });
    };
    for (const it of window.XyntalCosmetics.items) {
      if (typeof it.render !== 'function') continue;
      for (const size of [24, 96, 168]) for (const reduced of [false, true]) check(it.id, it.render({ size, reduced, small: size < 32 }), size);
    }
    return out;
  });
  for (const m of markup) {
    assert.ok(m.wellFormed, m.id + ' wohlgeformt bei ' + m.size);
    assert.ok(m.rootHidden, m.id + ' aria-hidden');
    assert.ok(!m.script, m.id + ' ohne Skript');
    assert.ok(!m.external, m.id + ' ohne externe Ressourcen');
    assert.ok(m.elements >= 1, m.id + ' hat Inhalt');
  }
  const small = markup.filter((m) => m.size === 24 && /deko/.test(m.id));
  const big = markup.filter((m) => m.size === 168 && /deko/.test(m.id));
  assert.ok(small.every((s) => s.elements <= big.find((b) => b.id === s.id).elements), 'Mini-Version unter 32 px ist nicht größer');

  // ---- Alles einsetzen: Größen, eindeutige IDs, Rahmen ohne Überlauf und mit freier Mitte ----
  const count = await mountAll(pg);
  assert.ok(count > 50, 'Teile eingesetzt: ' + count);
  await pg.waitForTimeout(700);
  const layout = await pg.evaluate(() => {
    const dupIds = [];
    const seen = new Set();
    document.querySelectorAll('[id]').forEach((e) => { if (seen.has(e.id)) dupIds.push(e.id); seen.add(e.id); });
    const dekos = [...document.querySelectorAll('[data-id]')].map((d) => {
      const s = d.querySelector('svg').getBoundingClientRect(), b = d.getBoundingClientRect();
      return { id: d.dataset.id, size: d.dataset.size, ok: Math.abs(s.width - b.width) < 1 && Math.abs(s.height - b.height) < 1 && s.width > 0 };
    });
    const frames = [...document.querySelectorAll('[data-frame]')].map((sf) => {
      const ov = sf.querySelector('.cx-frame-code'), a = sf.getBoundingClientRect(), o = ov.getBoundingClientRect();
      return { id: sf.dataset.frame, surface: sf.dataset.surface, overflowX: sf.scrollWidth - sf.clientWidth, overflowY: sf.scrollHeight - sf.clientHeight,
        same: Math.abs(a.width - o.width) < 1 && Math.abs(a.height - o.height) < 1, pe: getComputedStyle(ov).pointerEvents,
        rect: { x: a.x, y: a.y, w: a.width, h: a.height } };
    });
    const fx = [...document.querySelectorAll('[data-fx]')].map((c) => { const l = c.firstElementChild; const s = getComputedStyle(l); return { id: c.dataset.fx, pe: s.pointerEvents, ov: s.overflow, pos: s.position }; });
    return { dupIds, dekos, frames, fx };
  });
  assert.deepEqual(layout.dupIds, [], 'SVG-IDs seitenweit eindeutig');
  for (const d of layout.dekos) assert.ok(d.ok, d.id + ' füllt die Deko-Fläche bei ' + d.size);
  for (const f of layout.frames) {
    assert.ok(f.overflowX <= 0 && f.overflowY <= 0, f.id + ' ohne Überlauf auf ' + f.surface + ' (' + f.overflowX + '/' + f.overflowY + ')');
    assert.ok(f.same, f.id + ' deckt die Fläche ' + f.surface);
    assert.equal(f.pe, 'none', f.id + ' lässt Klicks durch');
  }
  for (const f of layout.fx) {
    assert.equal(f.pe, 'none', f.id + ' pointer-events');
    assert.equal(f.ov, 'hidden', f.id + ' overflow');
    assert.equal(f.pos, 'absolute', f.id + ' liegt über der Karte');
  }

  // Mitte frei: Pixel in der Flächenmitte (neben dem Text) hat die Flächenfarbe #123456.
  const shotBuf = await pg.screenshot({ fullPage: true });
  const centers = await pg.evaluate(async ({ b64, frames }) => {
    const img = new Image(); img.src = 'data:image/png;base64,' + b64; await img.decode();
    const cv = document.createElement('canvas'); cv.width = img.width; cv.height = img.height;
    const c2 = cv.getContext('2d'); c2.drawImage(img, 0, 0);
    const sx = window.scrollX, sy = window.scrollY;
    return frames.map((f) => {
      const x = Math.round(f.rect.x + sx + f.rect.w * 0.7), y = Math.round(f.rect.y + sy + f.rect.h / 2);
      const [r, g, b] = c2.getImageData(x, y, 1, 1).data;
      return { id: f.id, surface: f.surface, rgb: [r, g, b] };
    });
  }, { b64: shotBuf.toString('base64'), frames: layout.frames });
  for (const c of centers) {
    const d = Math.abs(c.rgb[0] - 0x12) + Math.abs(c.rgb[1] - 0x34) + Math.abs(c.rgb[2] - 0x56);
    assert.ok(d < 40, c.id + ' Mitte frei auf ' + c.surface + ' (' + c.rgb.join(',') + ')');
  }

  const running = await pg.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running').length);
  assert.ok(running > 20, 'ohne Einschränkung laufen Animationen (' + running + ')');

  if (shots) {
    // Für die Bilder Außenschein sichtbar lassen (die Überlaufprüfung oben lief mit overflow:auto)
    await pg.evaluate(() => document.querySelectorAll('[data-frame]').forEach((s) => { s.style.overflow = 'visible'; }));
    for (const r of await pg.locator('[data-shot]').all()) {
      const name = await r.getAttribute('data-shot');
      await r.screenshot({ path: `${shots}/${name}.png` });
    }
    // Effekte mitten im Abspielen
    await mountAll(pg);
    await pg.waitForTimeout(650);
    await pg.locator('[data-shot="effekte"]').screenshot({ path: `${shots}/effekte-650ms.png` });
    await pg.waitForTimeout(1600);
    await pg.locator('[data-shot="effekte"]').screenshot({ path: `${shots}/effekte-2250ms.png` });
  }
  assert.deepEqual(errors, [], 'keine Fehler, keine externen Anfragen');
  await ctx.close();

  // ---- Ohne Engine: Einträge landen in der Warteschlange ----
  {
    const q = await setup(browser, { noStub: true });
    const queue = await q.pg.evaluate(() => (window.XyntalCosmeticsQueue || []).map((e) => ({ id: e.id, kind: e.kind, type: e.type || null, items: Array.isArray(e.items) })));
    assert.equal(queue.filter((e) => e.kind === 'item' && e.type).length, ids.length, 'alle Teile in der Warteschlange');
    assert.deepEqual(queue.filter((e) => e.kind === 'pack' && e.items).map((e) => e.id).sort(), [...PACKS].sort(), 'Pakete in der Warteschlange');
    // Vorhandene Warteschlange wird weiterverwendet, nicht ersetzt
    const kept = await q.pg.evaluate((js) => { window.XyntalCosmeticsQueue = [{ id: 'fremd' }]; new Function(js)(); return window.XyntalCosmeticsQueue[0].id; }, JS);
    assert.equal(kept, 'fremd');
    assert.deepEqual(q.errors, []);
    await q.ctx.close();
  }

  // ---- Bewegung reduzieren: keine laufenden Animationen ----
  for (const ctxReduced of [false, true]) {
    const r = await setup(browser, { reduced: true });
    await mountAll(r.pg, { reduced: ctxReduced });
    await r.pg.waitForTimeout(300);
    const left = await r.pg.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running').map((a) => a.animationName || String(a.effect && a.effect.target && a.effect.target.className)));
    assert.deepEqual(left, [], 'prefers-reduced-motion stoppt alles (ctx.reduced=' + ctxReduced + ')');
    if (shots && ctxReduced) await r.pg.screenshot({ path: `${shots}/reduziert.png`, fullPage: true });
    assert.deepEqual(r.errors, []);
    await r.ctx.close();
  }
  // ctx.reduced allein (System ohne Einschränkung) stoppt Dekos, Effekte und Banner
  {
    const r = await setup(browser);
    await mountAll(r.pg, { reduced: true });
    const left = await r.pg.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running' && !(a.effect && a.effect.pseudoElement)).length);
    assert.equal(left, 0, 'ctx.reduced stoppt gerenderte Teile');
    await r.ctx.close();
  }

  await browser.close();
  console.log('cosmetics-code: ok (' + ids.length + ' Teile, ' + PACKS.length + ' Pakete)');
})().catch((e) => { console.error(e); process.exit(1); });
