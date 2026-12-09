// Store unter xyntal.com/store (public/store.html, shop-app.js): nur Admins sehen den Inhalt, Gäste und Nutzer „kommt bald“;
// Start, Kategorie, Kollektion, Detail mit Vorschau, Suche (Vorschläge, Tastatur, Tippfehler, Synonyme, Filter in der Adresse,
// zuletzt gesucht), Mega-Menü, Handy-Menü (Fokusfalle, ESC), Anwenden + Rückgängig, Kaufen (Doppelklick = ein Checkout,
// Abbruch), Gutschein, Admin-Status, Ansicht als Nutzer, Karten-Vorlagen, keine toten Links, keine Konsolenfehler,
// Profilseiten (Aurum, Atelier, Horizon): einzeln kaufen (Preis vom Server, Checkout-Body, 409), Anwenden, Seiten-Vorschau.
// Start: node tests/store-shop.cjs   (Server: python3 server.py auf Port 4173)
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const T = require('./design-overlay.cjs');
const base = `http://localhost:${process.env.PORT || 4173}`;

const ready = (pg) => pg.waitForSelector('.sh-main > .sh-wrap:not(.sh-boot)', { timeout: 15000 });
async function store(browser, opts) {
  const r = await T.open(browser, { admin: true, url: '/store', wait: '.sh-main > *', ...opts });
  await ready(r.pg);
  return r;
}
const nav = async (pg, href) => { await pg.click(`a[href="${href}"][data-link] >> nth=0`); await pg.waitForFunction((h) => location.pathname + location.search === h, href); };

(async () => {
  const browser = await chromium.launch();
  let checks = 0;
  const ok = (v, m) => { assert.ok(v, m); checks++; };

  // ---------- 1. Nicht öffentlich: Gast und Nutzer sehen „kommt bald“, keine Artikel, keine Entwürfe ----------
  for (const who of ['gast', 'nutzer']) {
    const r = await T.open(browser, { url: '/store/artikel/noir.x-siegel', wait: '.sh-soon', guest: who === 'gast' });
    ok(await r.pg.locator('.sh-soon h1').innerText() === 'Der Xyntal Store kommt bald.', `${who}: kommt bald`);
    ok(await r.pg.locator('[data-shop-bar].is-wait').count() === 1 && await r.pg.locator('[data-sh-q], [data-sh-mega]').count() === 0, `${who}: nur die leere Leiste (Platzhalter), keine Suche, kein Menü`);
    ok(await r.pg.locator('.sh-tile').count() === 0, `${who}: keine Artikel`);
    ok(await r.pg.locator('meta[name="robots"][content="noindex, nofollow"]').count() === 1, 'noindex');
    assert.deepEqual(r.errors, []);
    await r.ctx.close();
  }

  // ---------- 2. Admin: Start, Kategorien, Entwürfe markiert ----------
  const { ctx, pg, errors, s } = await store(browser, {});
  ok(await pg.locator('.sh-hero').count() === 0, 'kein Hero, die Kollektionen sind ausgeblendet (nico 09.12.)');
  ok(await pg.locator('.sh-sec h2', { hasText: 'Neu' }).count() === 0 && await pg.locator('.sh-sec h2', { hasText: 'Bundles' }).count() === 1, 'Abschnitte: nur Bundles (nico 09.12.)');
  ok(await pg.locator('.sh-tile.is-group').count() === 1 && await pg.locator('.sh-tile.is-group .sh-tile-name').innerText() === 'Noir' && await pg.locator('.sh-tile.is-group a[href="/store/kollektion/noir"]').count() === 1, 'Bundles = Überkategorien, Noir führt zur Kategorie');
  ok(await pg.locator('.sh-tile.is-tpl').count() === 0 && await pg.locator('.sh-sec').count() === 1, 'Start: nur der Abschnitt Bundles, keine Vorlagen (nico 09.12.)');
  await pg.click('.sh-tile.is-group a'); await pg.waitForFunction(() => location.pathname === '/store/kollektion/noir'); await ready(pg);
  const names = await pg.locator('.sh-tile-name').allInnerTexts();
  assert.deepEqual(names.slice().sort(), ['Dornenrose', 'Mondsichel', 'Rabenschwinge', 'X-Siegel'], `nur die vier dunklen Pakete: ${names}`); checks++;
  ok(await pg.locator('.sh-badge.is-draft').count() > 0, 'Entwürfe markiert');
  // Mega-Menü: öffnen, ESC schließt und gibt den Fokus zurück
  await pg.click('[data-sh-mega]');
  ok(await pg.locator('#sh-mega').isVisible(), 'Mega-Menü offen');
  await pg.keyboard.press('Escape');
  ok(await pg.locator('#sh-mega').isHidden() && await pg.evaluate(() => document.activeElement.matches('[data-sh-mega]')), 'ESC schließt Mega-Menü');
  // Kategorie und Kollektion
  await nav(pg, '/store/kategorie/bundle');
  ok(await pg.locator('.sh-head h1').innerText() === 'Bundles', 'Kategorie');
  await pg.goto(`${base}/store/kollektion/natur-elemente`); await ready(pg);
  ok(await pg.locator('.sh-tile-name', { hasText: 'Jade' }).count() === 0, 'Jade nicht im Store (ausgeblendet)');
  await pg.goto(`${base}/store/kategorie/bundle`); await ready(pg);
  ok(await pg.locator('.sh-tile.is-group').count() === 1 && await pg.locator('.sh-tile:not(.is-group)').count() === 0, 'Bundles-Seite zeigt nur Überkategorien');

  // ---------- 3. Suche ----------
  const q = pg.locator('[data-sh-q]');
  await pg.keyboard.press('/');
  ok(await pg.evaluate(() => document.activeElement.matches('[data-sh-q]')), '/ fokussiert die Suche');
  await q.fill('mondsichl'); // Tippfehler
  await pg.waitForSelector('#sh-sugg:not([hidden]) .sh-sugg-item');
  ok(await pg.locator('#sh-sugg .sh-sugg-h', { hasText: 'Bundles' }).count() === 1, 'Tippfehler: Gruppe Bundles');
  ok(await pg.locator('#sh-sugg .sh-sugg-h', { hasText: 'Rahmen' }).count() === 0, 'keine Einzelteile in den Vorschlägen');
  await pg.keyboard.press('ArrowDown');
  ok(await q.getAttribute('aria-activedescendant') === 'sh-sugg-0', 'Pfeiltaste wählt Vorschlag');
  await pg.keyboard.press('Escape');
  ok(await pg.locator('#sh-sugg').isHidden(), 'ESC schließt Vorschläge');
  await q.fill('rose');
  await pg.keyboard.press('Enter');
  await pg.waitForFunction(() => location.pathname === '/store/suche');
  ok(await pg.locator('.sh-tile-name', { hasText: 'Dornenrose' }).count() > 0 && await pg.locator('.sh-tile-name', { hasText: 'Frost' }).count() === 0, 'Suche rose → Dornenrose, ausgeblendete nicht');
  ok(new URL(pg.url()).searchParams.get('q') === 'rose', 'q in der Adresse');
  await nav(pg, '/store/suche?q=rose&typ=bundle');
  ok(await pg.locator('.sh-tile').count() >= 1 && (await pg.locator('.sh-tile small').allInnerTexts()).every((x) => x.startsWith('Bundle')), 'Filter typ in der Adresse');
  await pg.goto(`${base}/store/suche?q=xqzv`); await ready(pg);
  ok(await pg.locator('.sh-emptybox').count() === 1, 'leerer Zustand');
  await pg.goto(`${base}/store/suche?preis=frei`); await ready(pg);
  ok((await pg.locator('.sh-tile:not(.is-tpl) .sh-price').allInnerTexts()).every((x) => x === 'Kostenlos'), 'Preis-Filter');
  await q.fill(''); await q.focus();
  await pg.waitForSelector('#sh-sugg:not([hidden])');
  ok(await pg.locator('#sh-sugg .sh-sugg-h', { hasText: 'Zuletzt gesucht' }).count() === 1 && await pg.locator('#sh-sugg b', { hasText: 'rose' }).count() === 1, 'zuletzt gesucht');
  await pg.keyboard.press('Escape');
  await pg.keyboard.press('Control+k');
  ok(await pg.evaluate(() => document.activeElement.matches('[data-sh-q]')), 'Strg+K fokussiert die Suche');
  await pg.keyboard.press('Escape'); await pg.keyboard.press('Escape');

  // ---------- 4. Detail: Vorschau Karte/Profil/Handy, Anwenden, Rückgängig ----------
  await pg.goto(`${base}/store/artikel/kol.jade.rahmen`); await ready(pg);
  await pg.waitForSelector('[data-sh-stage] .my-card > .cx-frame[data-cx-id="kol.jade.rahmen"]');
  await pg.click('[data-sh-view="profile"]');
  await pg.waitForSelector('[data-sh-stage] .kst-prof');
  await pg.click('[data-sh-view="mobile"]');
  ok(await pg.locator('[data-sh-stage].is-mobile .my-card').count() === 1, 'Handy-Vorschau');
  await pg.click('[data-sh-apply]');
  await pg.waitForSelector('[data-sh-undo]');
  ok(s.look.frame === 'kol.jade.rahmen' && s.look.cursor === 'dot' && s.look.music_title === 'Mein Track', 'angewendet, Rest bleibt');
  ok((await pg.locator('.sh-note').innerText()).startsWith('Angewendet'), 'Erfolg');
  await pg.click('[data-sh-undo]');
  await pg.waitForSelector('[data-sh-apply]');
  ok(!s.look.frame, 'rückgängig');
  // Bundle anwenden: alle Teile
  await pg.goto(`${base}/store/artikel/kol.frost`); await ready(pg);
  await pg.click('[data-sh-apply]');
  await pg.waitForSelector('[data-sh-undo]');
  ok(s.look.theme === 'kol.frost.thema' && s.look.deco === 'kol.frost.deko' && s.look.plate === 'kol.frost.schild', 'Bundle angewendet');
  // Admin-Status
  await pg.goto(`${base}/store/artikel/noir.x-siegel`); await ready(pg);
  await pg.selectOption('[data-sh-admin-status] select', 'live');
  await pg.click('[data-sh-admin-status] button');
  await pg.waitForFunction(() => /geändert/.test(document.querySelector('[data-sh-admin-msg]').textContent));
  ok(s.status.length === 5 && s.status.every(([, st]) => st === 'live'), 'Status je Teil des Bundles');
  // Ansicht als Nutzer: Entwurf weg, Kaufen statt Anwenden
  await pg.click('[data-sh-as-user]');
  ok(await pg.locator('.sh-emptybox').count() === 1, 'als Nutzer: Entwurf nicht sichtbar');
  await pg.goto(`${base}/store/artikel/kol.mitternacht.rahmen`); await ready(pg);
  ok(await pg.locator('[data-sh-as-user]').getAttribute('aria-pressed') === 'false', 'Seitenwechsel setzt Ansicht zurück');
  await pg.click('[data-sh-as-user]');
  ok(await pg.locator('[data-sh-buy]').count() === 1, 'als Nutzer: Kaufen');
  ok(await pg.locator('.sh-tile .sh-badge.is-draft').count() === 0, 'als Nutzer: keine Entwurfs-Kacheln');
  // Overlay aus dem Store
  await pg.click('[data-sh-try]');
  await pg.waitForSelector('.dov [data-dov-pick="kol.mitternacht.rahmen"][aria-pressed="true"]');
  await pg.keyboard.press('Escape');
  await pg.waitForSelector('[data-dov-discard]');
  await pg.click('[data-dov-discard]');
  ok(await pg.locator('.dov').isHidden(), 'Overlay zu');

  // ---------- 5. Karten-Vorlagen, Meine Artikel, tote Links ----------
  await pg.goto(`${base}/store/vorlagen`); await ready(pg);
  ok(new URL(pg.url()).pathname === '/store' && await pg.locator('.sh-tile.is-tpl').count() === 0, '/store/vorlagen führt zum Store-Start (nur Pakete)');
  await pg.goto(`${base}/store/meine`); await ready(pg);
  ok(await pg.locator('.sh-head h1').innerText() === 'Meine Artikel', 'Meine Artikel');
  const hrefs = await pg.$$eval('a[href]', (as) => [...new Set(as.map((a) => a.getAttribute('href')))].filter((h) => h.startsWith('/') && !h.startsWith('//')));
  for (const h of hrefs) {
    const res = await pg.request.get(`${base}${h.split('#')[0]}`);
    ok(res.status() === 200, `Link ${h}: ${res.status()}`);
  }
  assert.deepEqual(errors, []);
  await ctx.close();

  // ---------- 6. Kaufen: Doppelklick = ein Checkout, Fehler mit erneutem Versuch ----------
  {
    const r = await T.open(browser, { admin: true, url: '/store/artikel/kol.jade.deko', wait: '.sh-main > *' });
    await ready(r.pg);
    let calls = 0;
    await r.ctx.route('https://api.xyntal.de/**', async (route) => { calls++; await new Promise((x) => setTimeout(x, 300)); await route.fulfill({ status: 500, contentType: 'application/json', body: '{"error":"test"}' }); });
    await r.pg.click('[data-sh-as-user]');
    await r.pg.locator('[data-sh-buy]').dblclick();
    await r.pg.waitForSelector('.sh-note.is-error');
    ok(calls <= 1, `Doppelklick: ${calls} Checkout`);
    ok(await r.pg.locator('[data-sh-buy]').isEnabled(), 'nach Fehler wieder klickbar');
    await r.ctx.close();
  }
  // ---------- 7. Rückkehr von Stripe: abgebrochen ----------
  {
    const r = await T.open(browser, { admin: true, url: '/store/artikel/kol.jade.deko?checkout=cancelled', wait: '.sh-main > *', init: () => sessionStorage.setItem('xy-pack-buy', 'store') });
    await ready(r.pg);
    await r.pg.click('[data-sh-as-user]');
    ok((await r.pg.locator('.sh-note').innerText()).includes('nichts berechnet'), 'Abbruch: nichts berechnet');
    ok(!new URL(r.pg.url()).searchParams.has('checkout'), 'checkout aus der Adresse');
    await r.ctx.close();
  }
  // ---------- 8. Handy: Menü als Vollbild, Fokusfalle, ESC ----------
  {
    const r = await store(browser, { width: 390, height: 844 });
    await r.pg.click('[data-sh-sheet-open]');
    ok(await r.pg.locator('#sh-sheet').isVisible(), 'Handy-Menü offen');
    ok(await r.pg.evaluate(() => document.documentElement.classList.contains('sh-locked')), 'Scroll gesperrt');
    for (let i = 0; i < 40; i++) await r.pg.keyboard.press('Tab');
    ok(await r.pg.evaluate(() => document.querySelector('#sh-sheet').contains(document.activeElement)), 'Fokus bleibt im Menü');
    await r.pg.keyboard.press('Escape');
    ok(await r.pg.locator('#sh-sheet').isHidden(), 'ESC schließt');
    ok(await r.pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'keine Seitenverbreiterung');
    assert.deepEqual(r.errors, []);
    await r.ctx.close();
  }
  // ---------- 9. Profilseiten: Kategorie, Vorschau mit echten Angaben, Anwenden, einzeln kaufen ----------
  {
    const r = await T.open(browser, { admin: true, url: '/store/kategorie/profilseite', wait: '.sh-main > *',
      init: (uid) => { try { localStorage.setItem('xyntal-app-session', JSON.stringify({ sb: uid, token: 'test', expiresAt: new Date(Date.now() + 36e5).toISOString() })); } catch { /* egal */ } }, initArg: T.UID });
    await ready(r.pg);
    const bodies = [];
    let mode = '409';
    await r.pg.route('https://api.xyntal.de/billing/design-item/price', (route) => route.fulfill({ contentType: 'application/json', body: JSON.stringify({ data: { cents: 899, currency: 'EUR', available: true }, error: null }) }));
    await r.pg.route('https://api.xyntal.de/billing/design-item/checkout', async (route) => {
      if (route.request().method() !== 'POST') return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'POST' } });
      bodies.push(JSON.parse(route.request().postData() || '{}'));
      await new Promise((x) => setTimeout(x, 300));
      if (mode === '409') return route.fulfill({ status: 409, contentType: 'application/json', body: JSON.stringify({ data: null, error: { code: 'CONFLICT', message: 'Du hast die Profilseite Aurum schon gekauft.' } }) });
      return route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify({ data: { checkoutId: 'cs_1', url: 'https://checkout.stripe.com/c/test', cents: 899 }, error: null }) });
    });
    await r.pg.route('https://checkout.stripe.com/**', (route) => route.fulfill({ contentType: 'text/html', body: '<p>stripe</p>' }));
    // Seit 09.12. listet der Store nur Pakete: Profilseiten stehen in keiner Liste mehr, ihre Seite bleibt erreichbar
    ok(await r.pg.locator('.sh-tile').count() === 0, 'Profilseiten nicht mehr gelistet');
    await r.pg.goto(`${base}/store/artikel/look.layout.aurum`); await ready(r.pg);
    await r.pg.waitForSelector('[data-sh-stage] .lkp-pv .lkp--aurum');
    ok((await r.pg.locator('[data-sh-stage] .lkp-h1').innerText()).replace(/\s+/g, ' ').trim() === 'Mia Berger', 'Vorschau mit dem eigenen Namen');
    ok(await r.pg.locator('[data-sh-stage] .lkp-lead').innerText() === 'Gründerin', 'Vorschau mit der eigenen Headline');
    ok(await r.pg.locator('[data-sh-stage] a[href]').count() === 0, 'Vorschau: keine echten Links');
    ok(await r.pg.locator('[data-sh-view="profile"]').count() === 0 && await r.pg.locator('[data-sh-combine]').count() === 0, 'Profilseite: Ansicht Seite/Handy, kein Kombinieren');
    await r.pg.click('[data-sh-view="mobile"]');
    await r.pg.waitForSelector('[data-sh-stage] .lkp-pv.is-mobile .lkp--aurum');
    // Admin besitzt alle: Anwenden setzt look.layout, Rest bleibt
    await r.pg.click('[data-sh-apply]');
    await r.pg.waitForSelector('[data-sh-undo]');
    ok(r.s.look.layout === 'aurum' && r.s.look.cursor === 'dot', 'Profilseite angewendet, Rest bleibt');
    ok((await r.pg.locator('.sh-note').innerText()).includes('deine Seite'), 'Hinweis Seite');
    await r.pg.click('[data-sh-undo]');
    await r.pg.waitForSelector('[data-sh-apply]');
    ok(!r.s.look.layout, 'Profilseite rückgängig');
    // Als Nutzer ohne Kauf: Kaufen-Knopf mit Serverpreis, 409 zeigt die Meldung des Servers, Kauf leitet zu Stripe
    await r.pg.click('[data-sh-as-user]');
    await r.pg.waitForSelector('[data-sh-buy-item]');
    ok((await r.pg.locator('[data-sh-buy-item]').innerText()).replace(/\s/g, ' ') === 'Für 8,99 € kaufen', 'Knopf Für 8,99 € kaufen');
    ok(await r.pg.locator('[data-sh-apply], [data-sh-buy]').count() === 0, 'kein Anwenden, nicht im Gestaltungspaket');
    ok((await r.pg.locator('.sh-facts').innerText()).replace(/\s/g, ' ').includes('8,99 €'), 'Preis in den Angaben');
    await r.pg.locator('[data-sh-buy-item]').dblclick();
    await r.pg.waitForSelector('.sh-note.is-error');
    ok(bodies.length === 1, `Doppelklick: ${bodies.length} Checkout`);
    ok(bodies[0].item === 'aurum' && bodies[0].returnTo === `${base}/store/artikel/look.layout.aurum` && Object.keys(bodies[0]).sort().join() === 'item,returnTo', 'Checkout-Body { item, returnTo }');
    ok((await r.pg.locator('.sh-note').innerText()).includes('schon gekauft'), '409: Meldung des Servers');
    mode = '201';
    await Promise.all([r.pg.waitForURL('https://checkout.stripe.com/**'), r.pg.click('[data-sh-buy-item]')]);
    ok(bodies.length === 2, 'Weiterleitung zu Stripe');
    assert.deepEqual(r.errors, []);
    await r.ctx.close();
  }
  // ---------- 10. Rückkehr von Stripe nach Profilseiten-Kauf: abgebrochen ----------
  {
    const r = await T.open(browser, { admin: true, url: '/store/artikel/look.layout.horizon?checkout=cancelled', wait: '.sh-main > *', init: () => sessionStorage.setItem('xy-item-buy', JSON.stringify({ item: 'horizon', at: Date.now() })) });
    await ready(r.pg);
    ok((await r.pg.locator('.sh-note').innerText()).includes('nichts berechnet'), 'Profilseite: Abbruch');
    ok(!new URL(r.pg.url()).searchParams.has('checkout') && await r.pg.evaluate(() => sessionStorage.getItem('xy-item-buy')) === null, 'Merker und checkout weg');
    await r.ctx.close();
  }
  // ---------- 11. Zwei Merker (Stripe-Seite verlassen, dann das andere gekauft): nur der zuletzt gesetzte gilt, danach beide weg ----------
  const flagsGone = (pg) => pg.evaluate(() => ['xy-item-buy', 'xy-pack-buy', 'xy-pack-buy-at'].every((k) => sessionStorage.getItem(k) === null));
  {
    // erst Profilseite angefangen, dann Gestaltungspaket gekauft → Paket-Bestätigung
    const r = await T.open(browser, { admin: true, url: '/store/artikel/kol.jade.deko?checkout=success', wait: '.sh-main > *', init: () => {
      if (sessionStorage.getItem('test-set')) return;
      sessionStorage.setItem('test-set', '1');
      sessionStorage.setItem('xy-item-buy', JSON.stringify({ item: 'aurum', at: 1000 }));
      sessionStorage.setItem('xy-pack-buy', 'store'); sessionStorage.setItem('xy-pack-buy-at', '2000');
    } });
    await ready(r.pg);
    await r.pg.click('[data-sh-as-user]');
    // Paket-Bestätigung lief: Freischaltung geprüft (Admin hat das Paket schon) statt „Aurum wird freigeschaltet“
    ok((await r.pg.locator('.sh-main').innerText()).includes('Alle Designs gehören jetzt dir'), 'neuerer Paket-Merker: Paket-Bestätigung');
    ok(await flagsGone(r.pg), 'beide Merker weg (Paket)');
    await r.pg.goto(`${base}/store/artikel/look.layout.aurum`); await ready(r.pg);
    await r.pg.click('[data-sh-as-user]');
    ok(await r.pg.locator('[data-sh-recheck-item]').count() === 0, 'kein „Aurum wird freigeschaltet“');
    await r.ctx.close();
  }
  {
    // erst Gestaltungspaket angefangen, dann Profilseite gekauft → Profilseiten-Bestätigung
    const r = await T.open(browser, { admin: true, url: '/store/artikel/look.layout.aurum?checkout=success', wait: '.sh-main > *', init: () => {
      if (sessionStorage.getItem('test-set')) return;
      sessionStorage.setItem('test-set', '1');
      sessionStorage.setItem('xy-pack-buy', 'store'); sessionStorage.setItem('xy-pack-buy-at', '1000');
      sessionStorage.setItem('xy-item-buy', JSON.stringify({ item: 'aurum', at: 2000 }));
    } });
    await ready(r.pg);
    await r.pg.click('[data-sh-as-user]');
    // Profilseiten-Bestätigung lief (Admin besitzt Aurum schon), nicht die des Pakets
    const txt = await r.pg.locator('.sh-main').innerText();
    ok(txt.includes('Aurum gehört jetzt dir') && !txt.includes('Alle Designs gehören jetzt dir') && await r.pg.locator('[data-sh-recheck]').count() === 0, 'neuerer Profilseiten-Merker: Profilseiten-Bestätigung');
    ok(await flagsGone(r.pg), 'beide Merker weg (Profilseite)');
    await r.ctx.close();
  }
  await browser.close();
  console.log(`store-shop: ${checks} Prüfungen grün`);
})().catch((e) => { console.error(e); process.exit(1); });
