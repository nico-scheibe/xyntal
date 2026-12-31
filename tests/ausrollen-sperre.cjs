// Liegt nach einem Abbruch noch eine git-Sperre im Zwischenspeicher, veröffentlicht update() trotzdem den neuen Stand.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'sperre-'));
(async () => {
  try {
    const git = (dir, ...a) => execFileSync('git', ['-C', dir, '-c', 'user.name=t', '-c', 'user.email=t@example.com', ...a], { encoding: 'utf8' }).trim();
    const quelle = path.join(tmp, 'quelle');
    fs.mkdirSync(path.join(quelle, 'public'), { recursive: true });
    for (const f of ['index.html', 'login.html', '404.html']) fs.writeFileSync(path.join(quelle, 'public', f), f);
    git(quelle, 'init', '-q', '-b', 'main'); git(quelle, 'add', '-A'); git(quelle, 'commit', '-qm', 'x');
    const source = fs.readFileSync(path.resolve(__dirname, '../hosting/daki/server.cjs'), 'utf8');
    const fn = source.slice(source.indexOf('async function update()'), source.indexOf('// Zähler der Warteliste'));
    const state = path.join(tmp, '.deploy'), cache = path.join(state, 'repo.git');
    fs.mkdirSync(state);
    execFileSync('git', ['init', '--bare', cache], { stdio: 'ignore' });
    fs.writeFileSync(path.join(cache, 'shallow.lock'), '');
    const run = new Function('exec', 'execFileSync', 'fs', 'path', 'state', 'cache', 'repository', 'activeFile', 'console',
      'let root, commit, updating = false;' + fn + '; return update().then(() => commit);');
    const commit = await run(require('node:util').promisify(require('node:child_process').execFile), execFileSync, fs, path, state, cache, 'file://' + quelle, path.join(state, 'active.json'), { log() {}, error() {} });
    assert.equal(commit, git(quelle, 'rev-parse', 'HEAD'));
    console.log('PASS: Ausrollen übersteht eine liegen gebliebene git-Sperre');
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
})().catch((e) => { console.error(e); process.exit(1); });
