// Profilseiten-Designs Aurum, Atelier, Horizon auf xyntal.com/name (card-look.js, card-look-pages.js/.css, u.js):
// nur echte Angaben (keine erfundenen Inhalte, Abschnitte ohne Daten fehlen), Plattform-Knöpfe sichtbar und bedienbar,
// Handy ohne Überlappung und Seitenverbreiterung, Ziele ab 44 px, Bewegung nur mit feiner Maus und ohne „weniger
// Bewegung“, Horizon-Vorhang unter dem Text, ohne Freigabe (get_card_look ohne layout) die Standard-Seite,
// Katalog: drei Artikel „Profilseiten“, preis 'einzeln', nicht im Gestaltungspaket. Keine Konsolenfehler.
// Start: PORT=4173 node tests/profilseiten-designs.cjs   (Server: python3 server.py)
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const base = `http://localhost:${process.env.PORT || 4173}`;
const UID = '00000000-0000-0000-0000-000000000001';
const full = { handle: 'nico', name: 'Nico Beispiel', role: 'Entwicklung', level: 'Fortgeschritten', city: 'Hamburg', mode: 'Hybrid', hours: 12,
  looking: 'Mitgründer:in', skills: ['Qt', 'TypeScript'], pitch: 'Ich baue Dinge', user_id: UID, design: {},
  links: [{ id: '11111111-1111-1111-1111-111111111111', title: 'Xyntal App', url: 'https://github.com/x/y' }, { title: 'Discord', url: 'nico#1234' }],
  profile: { headline: 'Gründer', about: 'Ich baue Xyntal.', offer: 'Erfahrung mit Apps', seek: 'Ein Team' } };
const bare = { handle: 'nico', name: 'Nico', user_id: UID, design: {}, profile: {} };
const LAYOUTS = ['aurum', 'atelier', 'horizon'];

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  let checks = 0;
  const ok = (v, m) => { assert.ok(v, m); checks++; };
  const open = async ({ look, card = full, reduced, mobile } = {}) => {
    const ctx = await browser.newContext({ viewport: mobile ? { width: 390, height: 844 } : { width: 1366, height: 900 }, isMobile: !!mobile, hasTouch: !!mobile,
      locale: 'de-DE', reducedMotion: reduced ? 'reduce' : 'no-preference' });
    await ctx.addInitScript(() => { try { localStorage.setItem('xyntal-lang', 'de'); } catch { /* */ } });
    const pg = await ctx.newPage();
    pg.on('pageerror', (e) => errors.push(e.message));
    pg.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|net::ERR/.test(m.text())) errors.push(m.text()); });
    await pg.route('**/rest/v1/rpc/**', (r) => r.fulfill({ contentType: 'application/json', body: 'null' }));
    await pg.route('**/rest/v1/rpc/get_public_card', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify(card) }));
    await pg.route('**/rest/v1/rpc/get_card_look', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify(look || {}) }));
    await pg.goto(`${base}/nico`);
    await pg.waitForSelector('.pf--links .pf-main');
    return { ctx, pg };
  };
  const text = (pg) => pg.$eval('.lkp', (e) => e.innerText.replace(/\s+/g, ' '));

  for (const layout of LAYOUTS) {
    // ---- 1. Desktop: echte Angaben, Plattform-Knöpfe, Bewegung mit Maus ----
    {
      const { ctx, pg } = await open({ look: { layout } });
      await pg.waitForSelector(`.pf.has-lkp--${layout} > .lkp.lkp--${layout}`);
      const t = await text(pg);
      ok(t.includes('Nico Beispiel') && t.includes('Gründer') && t.includes('Xyntal App') && t.includes('Ich baue Xyntal.'), `${layout}: echte Angaben`);
      ok(!/Lorem|Beispielprojekt|Kunde|Award|\d+\s?\+/.test(t), `${layout}: nichts erfunden`);
      ok(await pg.locator('.lkp a[data-link-id="11111111-1111-1111-1111-111111111111"][href="https://github.com/x/y"][target="_blank"]').count() >= 1, `${layout}: Link mit Zählung`);
      ok(await pg.locator('.lkp button[data-copy-text="nico#1234"]').count() >= 1, `${layout}: Text-Eintrag zum Kopieren`);
      ok(await pg.locator('.pf-actions').isVisible() && await pg.locator('.pf-side > .bp-stage').isHidden() && await pg.locator('.pf-main > .pf-head').isHidden(), `${layout}: Plattform-Knöpfe sichtbar, Standard-Seite aus`);
      ok(await pg.locator('.lkp.is-live').count() === 1, `${layout}: Bewegung mit feiner Maus`);
      ok(await pg.locator('.lkp-foot').count() === 1, `${layout}: Fußzeile`);
      if (layout === 'horizon') {
        await pg.waitForTimeout(1800);
        const top = await pg.evaluate(() => {
          const h = document.querySelector('.lkp-h1'), r = h.getBoundingClientRect();
          const bar = document.querySelector('.lkp-bar.is-top').getBoundingClientRect();
          return { hit: !!document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)?.closest('.lkp-h1'), bar: Math.round(bar.height) };
        });
        ok(top.hit && top.bar === 72, `horizon: Titel über dem Vorhang, Balken 72 px (${top.bar})`);
        await pg.setViewportSize({ width: 800, height: 900 }); // schmaler: der Streifen läuft über
        await pg.waitForTimeout(200);
        const box = await pg.$eval('[data-lkp-strip-box]', (e) => ({ over: e.scrollWidth > e.clientWidth, left: e.scrollLeft }));
        await pg.click('[data-lkp-strip="1"]');
        await pg.waitForTimeout(800);
        const after = await pg.$eval('[data-lkp-strip-box]', (e) => e.scrollLeft);
        ok(box.over && after > box.left, `horizon: Filmstreifen blättert (${box.left} → ${after})`);
      }
      await ctx.close();
    }
    // ---- 2. Handy: keine Verbreiterung, Ziele ab 44 px, nichts überlappt, keine Dauerbewegung ----
    {
      const { ctx, pg } = await open({ look: { layout }, mobile: true });
      await pg.waitForSelector(`.lkp--${layout}`);
      await pg.waitForTimeout(1800);
      ok(await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${layout} Handy: keine Seitenverbreiterung`);
      const small = await pg.$$eval('.lkp a[href], .lkp button, .pf.has-lkp .pf-actions .btn', (els) => els.filter((e) => e.offsetParent).map((e) => {
        const r = e.getBoundingClientRect(); return r.height < 44 || r.width < 44 ? `${e.className || e.tagName}:${Math.round(r.width)}x${Math.round(r.height)}` : null; }).filter(Boolean));
      ok(small.length === 0, `${layout} Handy: Ziele ab 44 px (${small.join(', ')})`);
      const overlap = await pg.$$eval('.lkp h1, .lkp h2, .lkp-lead, .lkp-kicker', (els) => {
        const rs = els.filter((e) => e.offsetParent).map((e) => e.getBoundingClientRect());
        for (let i = 0; i < rs.length; i++) for (let j = i + 1; j < rs.length; j++) {
          const a = rs[i], b = rs[j];
          if (a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1) return true;
        }
        return false;
      });
      ok(!overlap, `${layout} Handy: Überschriften überlappen nicht`);
      ok(await pg.locator('.lkp.is-live').count() === 0, `${layout} Handy: keine Dauerbewegung ohne Maus`);
      await ctx.close();
    }
    // ---- 3. Weniger Bewegung: Standbild ----
    {
      const { ctx, pg } = await open({ look: { layout }, reduced: true });
      await pg.waitForSelector(`.lkp--${layout}.is-still`);
      const running = await pg.$eval('.lkp', (e) => e.getAnimations({ subtree: true }).filter((a) => a.playState === 'running').length);
      ok(running === 0, `${layout}: weniger Bewegung = keine Animation (${running})`);
      await ctx.close();
    }
    // ---- 4. Wenig Angaben: Abschnitte ohne Daten fehlen ----
    {
      const { ctx, pg } = await open({ look: { layout }, card: bare });
      await pg.waitForSelector(`.lkp--${layout}`);
      const t = await text(pg);
      ok(t.includes('Nico'), `${layout} leer: Name`);
      ok(await pg.locator('.lkp [data-link-id], .lkp [data-copy-text], .lkp-marquee, .lkp-steps, .lkp-index, .lkp-strip, .lkp-collage').count() === 0, `${layout} leer: keine leeren Abschnitte`);
      ok(!/Über mich|Ich biete|Ich suche|Skills/.test(t), `${layout} leer: keine leeren Überschriften`);
      await ctx.close();
    }
  }

  // ---- 5. Ohne Freigabe: Server liefert kein layout → Standard-Seite ----
  {
    const { ctx, pg } = await open({ look: { font: 'serif' } });
    await pg.waitForTimeout(500);
    ok(await pg.locator('.lkp').count() === 0 && await pg.locator('.pf-side > .bp-stage').isVisible(), 'ohne Freigabe: Standard-Seite');
    await ctx.close();
  }

  // ---- 6. Katalog und Regeln im Browser ----
  {
    const { ctx, pg } = await open({});
    const r = await pg.evaluate(async () => {
      if (!window.XyntalKatalog) await new Promise((ok) => { const s = document.createElement('script'); s.src = '/design-katalog.js?v=2'; s.onload = ok; document.head.appendChild(s); });
      const L = window.XyntalLook;
      const arts = window.XyntalKatalog.build().filter((a) => a.typ === 'profilseite');
      return { arts: arts.map((a) => [a.id, a.preis, a.kategorie, a.ebene, !!a.blurb]),
        tiers: ['aurum', 'atelier', 'horizon'].map((v) => L.OPTIONS.layout.find((o) => o[0] === v)[2]),
        pack: L.usable('layout', 'aurum', { allowed: true, items: [] }), owned: L.usable('layout', 'aurum', { allowed: false, items: ['aurum'] }),
        other: L.usable('layout', 'atelier', { allowed: true, items: ['aurum'] }), admin: L.usable('layout', 'horizon', { admin: true }) };
    });
    ok(r.arts.length === 3 && r.arts.every(([, preis, kat, ebene, blurb]) => preis === 'einzeln' && kat === 'Profilseiten' && ebene === 'seite' && blurb), `Katalog: drei Profilseiten (${JSON.stringify(r.arts)})`);
    ok(r.tiers.every((x) => x === 'item'), 'Stufe item');
    ok(!r.pack && r.owned && !r.other && r.admin, 'nur mit Kauf (oder Admin), nicht mit dem Gestaltungspaket');
    await ctx.close();
  }

  await browser.close();
  assert.deepEqual(errors, []);
  console.log(`profilseiten-designs: ${checks} Prüfungen grün`);
})().catch((e) => { console.error(e); process.exit(1); });
