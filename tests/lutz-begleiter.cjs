// Lutz, der Begleiter: Dateien da, Rundgang-Stellen gibt es wirklich, Profilseiten und Admin bleiben frei.
const fs = require('fs'), path = require('path'), assert = require('assert');
const P = (f) => path.join(__dirname, '..', 'public', f), lies = (f) => fs.readFileSync(P(f), 'utf8');
const js = lies('lutz.js'), chat = lies('site-chat.js');
// Die Krake ist seit dem 01.01.2027 raus (nico)
for (const f of fs.readdirSync(P('.')).filter((f) => /\.(html|js|css)$/.test(f))) assert(!/xyno(?!-ticket")|\bkrake/i.test(lies(f)), `${f}: Hier steht noch die Krake`);
const block = js.slice(js.indexOf('const SEITEN = '), js.indexOf('const SONST'));
const SEITEN = new Function(block + '; return SEITEN;')();
let stellen = 0;
for (const [name, s] of Object.entries(SEITEN)) {
  const datei = (name || 'index') + '.html'; assert(fs.existsSync(P(datei)), `Seite fehlt: ${datei}`);
  assert(s.t.length === 2 && s.t.every(Boolean), `Text fehlt: ${name}`);
  for (const [ort, text] of s.rund || []) { stellen++; assert(lies(datei).includes(`id="${ort.slice(1)}"`), `${datei}: ${ort} gibt es nicht mehr, Rundgang in lutz.js anpassen`); assert(text.length === 2 && text.every(Boolean)); }
}
assert(chat.includes('script[src^="/u.js"]') && lies('u.html').includes('src="/u.js'), 'Profilseiten der Mitglieder müssen ohne Lutz bleiben');
assert(chat.includes('page-admin'), 'Admin muss ohne Lutz bleiben');
console.log(`Lutz: ${Object.keys(SEITEN).length} Seiten, ${stellen} Stationen in Ordnung`);
