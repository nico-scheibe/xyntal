// Store-Adressen im echten Server (hosting/daki/server.cjs): /store ist noindex und liefert store.html für Unterseiten,
// die vorbereitete Weiterleitung /vorlagen → /store/vorlagen ist ohne STORE_PUBLIC=1 aus. Startet den Server zweimal
// in einem Temp-Ordner, der auf public/ dieses Repos zeigt. Kein Netz nötig außer git ls-remote (fällt sonst auf eine feste ID zurück).
const { spawn, execFileSync } = require('child_process');
const fs = require('fs'), path = require('path'), os = require('os'), http = require('http');
const repo = path.join(__dirname, '..');
let sha = '0'.repeat(40);
try { sha = execFileSync('git', ['ls-remote', 'origin', 'refs/heads/main'], { cwd: repo, timeout: 20000 }).toString().split(/\s+/)[0] || sha; } catch {}
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'xy-srv-'));
fs.mkdirSync(path.join(dir, '.deploy', sha), { recursive: true });
for (const f of fs.readdirSync(path.join(repo, 'hosting/daki'))) if (f.endsWith('.cjs')) fs.copyFileSync(path.join(repo, 'hosting/daki', f), path.join(dir, f));
fs.symlinkSync(path.join(repo, 'public'), path.join(dir, '.deploy', sha, 'public'));
fs.writeFileSync(path.join(dir, '.deploy', 'active.json'), JSON.stringify({ commit: sha }));
const get = (port, p) => new Promise((ok, no) => http.get({ host: '127.0.0.1', port, path: p }, (r) => { r.resume(); ok(r); }).on('error', no));
let n = 0;
const check = (c, msg) => { if (!c) { console.error('FEHLER: ' + msg); process.exitCode = 1; } else n++; };
async function run(flag, port) {
  const p = spawn('node', ['server.cjs'], { cwd: dir, env: { ...process.env, PORT: String(port), STORE_PUBLIC: flag } });
  for (let i = 0; i < 40; i++) { try { await get(port, '/404.html'); break; } catch { await new Promise((r) => setTimeout(r, 150)); } }
  try {
    for (const u of ['/store', '/store/kategorie/rahmen', '/store/artikel/kol.jade.deko', '/store/vorlagen', '/store/suche']) {
      const r = await get(port, u);
      check(r.statusCode === 200, `${u} → ${r.statusCode}`);
      check(/noindex/.test(r.headers['x-robots-tag'] || ''), `${u} ohne noindex`);
    }
    check((await get(port, '/store/../admin.html')).statusCode !== 200, 'Pfad mit .. wird nicht ausgeliefert');
    const v = await get(port, '/vorlagen?q=x');
    if (flag === '1') check(v.statusCode === 301 && v.headers.location === '/store/vorlagen?q=x', 'mit STORE_PUBLIC=1: /vorlagen → /store/vorlagen');
    else check(v.statusCode === 200, 'ohne STORE_PUBLIC bleibt /vorlagen, wie es ist');
    check((await get(port, '/vorlagen/abc')).statusCode === 200, 'einzelne Vorlage bleibt erreichbar');
    const sm = fs.readFileSync(path.join(repo, 'public/sitemap.xml'), 'utf8');
    check(!/\/store/.test(sm), 'Store nicht in der Sitemap');
  } finally { p.kill(); }
}
(async () => {
  await run('', 4191);
  await run('1', 4192);
  fs.rmSync(dir, { recursive: true, force: true });
  if (!process.exitCode) console.log(`store-weiterleitungen: ${n} Prüfungen grün`);
})();
