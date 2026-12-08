// Katalog der Profil-Designs = Tabelle public.cosmetic_items (Migration 20270108120000_design_pakete_entwurf.sql).
// Jedes Teil, das die Engine kennt, braucht eine Zeile mit gleichem Paket und Typ – sonst gilt es serverseitig als
// gesperrt und verschwindet für alle Nicht-Admins. Neue Teile: Zeile in einer neuen Migration ergänzen.
// Start: python3 server.py (Port 4173), dann node tests/cosmetics-katalog.cjs
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const BASE = process.env.BASE || 'http://localhost:4173';
const sql = fs.readFileSync(path.join(__dirname, '..', 'supabase', 'migrations', '20270108120000_design_pakete_entwurf.sql'), 'utf8');
const rows = new Map();
for (const m of sql.matchAll(/^\s*\('([a-z0-9.-]+)', (?:'([a-z0-9.-]+)'|null), '([A-Za-z]+)', '([^']*)', '(entwurf|admin_only|live)'\)/gm)) {
  rows.set(m[1], { pack: m[2] || null, typ: m[3], kollektion: m[4], status: m[5] });
}

(async () => {
  assert.ok(rows.size > 100, `zu wenige Zeilen in der Migration: ${rows.size}`);
  const browser = await chromium.launch();
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(`${BASE}/cosmetics-matrix.html?c=kol.jade.deko,noir.dornenrose.rahmen`, { waitUntil: 'load' });
  await page.waitForFunction(() => document.documentElement.dataset.cxmReady === '1', null, { timeout: 15000 });
  const items = await page.evaluate(() => window.XyntalCosmetics.list().map((i) => ({ id: i.id, pack: i.packId || null, typ: i.type, status: i.status })));
  await browser.close();
  assert.deepEqual(errors, []);
  assert.ok(items.length > 100, `Engine kennt zu wenige Teile: ${items.length}`);
  const ids = new Set(items.map((i) => i.id));
  for (const it of items) {
    const r = rows.get(it.id);
    assert.ok(r, `${it.id} fehlt in public.cosmetic_items`);
    assert.equal(r.typ, it.typ, `${it.id}: Typ`);
    assert.equal(r.pack, it.pack, `${it.id}: Paket`);
    // Was in der Engine als live gilt, muss auch in der Datenbank starten als live (und umgekehrt)
    assert.equal(r.status === 'live', it.status === 'live', `${it.id}: Status Engine ${it.status} / DB ${r.status}`);
  }
  for (const id of rows.keys()) assert.ok(ids.has(id), `${id} steht in der Migration, aber nicht im Katalog`);
  console.log(`cosmetics-katalog: ${items.length} Teile, Engine und Datenbank gleich`);
})().catch((e) => { console.error(e); process.exit(1); });
