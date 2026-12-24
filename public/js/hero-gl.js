/* ==========================================================================
   Xyntal · Einstieg: Logo und Zeichen aus Lichtpunkten

   Jeder Punkt hat einen festen Platz auf einer der zwei Logo-Linien.
   Am Anfang liegen alle verstreut und finden zusammen, danach wechseln sie
   zwischen Logo, zwei Personen, Schloss und Haken (SHAPES). Die Maus (oder der
   Finger) schiebt sie auseinander, danach suchen sie ihren Platz wieder.

   Die Physik läuft auf der CPU (ein paar tausend Punkte, je eine Feder).
   Gezeichnet wird mit WebGL (ein Draw-Call, GL_POINTS). Gibt es kein WebGL
   (abgeschaltet, Treiber gesperrt, Kontext verloren), zeichnet dieselbe
   Animation auf einem normalen 2D-Canvas mit weniger Punkten. Erst wenn auch
   das nicht geht, bleibt das Logo als SVG stehen (Klasse „no-gl“).
   Schnittstelle: window.XyHero = { start(), spread(0..1), ok, mode }

   Weihnachtszeitraum (Klasse „xmas-hero“ aus js/neu-boot.js): Diese Datei lädt js/xmas-tree-gl.js nach und
   startet sich danach neu. Die Erweiterung (window.XyXmasTree) liefert Punktzahl, Baum-Ziele, Größe/Deckkraft
   je Punkt (aLook) und eine zweite Ebene (Stern, Kugeln, Funken). Dann läuft auch unter 860 px und bei
   reduzierter Bewegung ein 2D-Canvas (Standbild). Ohne die Klasse bleibt das X genau wie bisher.
   ========================================================================== */
(function main() {
  'use strict';

  var canvas = document.querySelector('[data-hero-gl]');
  var hero = document.querySelector('[data-hero]');
  var wanted = !!(window.XyHero && window.XyHero.wantStart);   // start() kam, bevor der Lichtbaum geladen war
  var api = (window.XyHero = { ok: false, mode: 'none', start: function () {}, spread: function () {}, settle: function () {} });
  if (!canvas || !hero) return;
  var xmas = document.documentElement.classList.contains('xmas-hero');
  if (xmas && !window.XyXmasTree) {
    api.xmas = 'pending';
    api.start = function () { api.wantStart = true; };
    var tag = document.createElement('script');
    tag.src = '/js/xmas-tree-gl.js?v=5';
    tag.onload = function () { if (window.XyXmasTree) main(); else tag.onerror(); };
    tag.onerror = function () {
      api.xmas = 'none'; document.documentElement.classList.add('xmas-tree-none');
      try { document.dispatchEvent(new CustomEvent('xmas:tree', { detail: { phase: 'none' } })); } catch (e) {}
    };
    document.head.appendChild(tag);
    return;
  }
  var tree = xmas ? window.XyXmasTree : null;

  var calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var small = window.matchMedia('(max-width: 760px)').matches;
  // WebGL nur ab 860 px und ohne reduzierte Bewegung. Sonst bleibt das Logo als SVG stehen (Klasse „no-gl“).
  var wide = window.matchMedia('(min-width: 860px)');
  var phone = !wide.matches;
  if (!tree) {
    if (calm || !wide.matches) { document.documentElement.classList.add('no-gl'); return; }
    // Wird das Fenster unter 860 px verkleinert, hört die Animation auf und das SVG erscheint.
    if (wide.addEventListener) wide.addEventListener('change', function (e) { if (!e.matches) narrowed(); });
    else if (wide.addListener) wide.addListener(function (e) { if (!e.matches) narrowed(); });
  }
  function narrowed() { stop(); document.documentElement.classList.add('no-gl'); }

  // ---------- Zeichner 1: WebGL ----------
  var VS = [
    'attribute vec3 aPos;',      // x, y in CSS-Pixeln, z = Energie (0..1)
    'attribute vec3 aCol;',
    'attribute vec2 aMeta;',     // Größe, Zufallswert
    'attribute vec2 aLook;',     // Deckkraft- und Größenfaktor (nur Lichtbaum, sonst fest 1, 1)
    'uniform vec2 uRes; uniform vec2 uCenter; uniform float uDpr; uniform float uSpread; uniform float uFade;',
    'varying vec3 vCol; varying float vA;',
    'void main(){',
    '  vec2 p = aPos.xy;',
    '  p = uCenter + (p - uCenter) * (1.0 + uSpread * (0.25 + aMeta.y * 2.2));',
    '  vec2 c = p / uRes * 2.0 - 1.0;',
    '  gl_Position = vec4(c.x, -c.y, 0.0, 1.0);',
    '  float e = aPos.z;',
    '  gl_PointSize = aMeta.x * uDpr * (1.0 + e * 1.6) * aLook.y;',
    '  vCol = mix(aCol, vec3(1.0), e * 0.65);',
    '  vA = uFade * (0.5 + 0.6 * aMeta.y) * (1.0 + e) * (1.0 - uSpread * 0.85) * aLook.x;',
    '}'
  ].join('\n');
  var FS = [
    'precision mediump float;',
    'varying vec3 vCol; varying float vA;',
    'void main(){',
    '  float d = length(gl_PointCoord - 0.5);',
    '  float a = smoothstep(0.5, 0.12, d) * vA;',
    '  gl_FragColor = vec4(vCol * a, a);',
    '}'
  ].join('\n');

  var gl = null, loc = null, bPos = null, ctx = null;
  function initGL() {
    try {
      var g = canvas.getContext('webgl', { alpha: true, antialias: false, premultipliedAlpha: true }) ||
              canvas.getContext('experimental-webgl', { alpha: true, antialias: false, premultipliedAlpha: true });
      if (!g) return false;
      var sh = function (type, src) { var s = g.createShader(type); g.shaderSource(s, src); g.compileShader(s); return g.getShaderParameter(s, g.COMPILE_STATUS) ? s : null; };
      var vs = sh(g.VERTEX_SHADER, VS), fs = sh(g.FRAGMENT_SHADER, FS);
      if (!vs || !fs) return false;
      var prog = g.createProgram();
      g.attachShader(prog, vs); g.attachShader(prog, fs); g.bindAttribLocation(prog, 0, 'aPos'); g.linkProgram(prog);   // aPos immer an Stelle 0 (aLook darf abgeschaltet sein)
      if (!g.getProgramParameter(prog, g.LINK_STATUS)) return false;
      g.useProgram(prog);
      loc = {
        pos: g.getAttribLocation(prog, 'aPos'), col: g.getAttribLocation(prog, 'aCol'), meta: g.getAttribLocation(prog, 'aMeta'), look: g.getAttribLocation(prog, 'aLook'),
        res: g.getUniformLocation(prog, 'uRes'), center: g.getUniformLocation(prog, 'uCenter'), dpr: g.getUniformLocation(prog, 'uDpr'),
        spread: g.getUniformLocation(prog, 'uSpread'), fade: g.getUniformLocation(prog, 'uFade')
      };
      g.enable(g.BLEND); g.blendFunc(g.ONE, g.ONE);   // Licht addiert sich
      g.disable(g.DEPTH_TEST);
      gl = g;
      return true;
    } catch (e) { return false; }
  }
  // ---------- Zeichner 2: 2D-Canvas (Ersatz) ----------
  // Ein Canvas, das schon einen WebGL-Kontext hatte, gibt keinen 2D-Kontext mehr her: deshalb ein neues Element.
  function init2D() {
    try {
      var fresh = canvas.cloneNode(false);
      canvas.parentNode.replaceChild(fresh, canvas);
      canvas = fresh;
      ctx = canvas.getContext('2d');
      gl = null;
      return !!ctx;
    } catch (e) { return false; }
  }

  var force2d = /[?&]hero=2d\b/.test(location.search);   // zum Prüfen des Ersatzes: /?hero=2d
  if (tree && (calm || phone)) force2d = true;              // Lichtbaum am Handy und als Standbild: 2D
  var mode = (!force2d && initGL()) ? 'gl' : (init2D() ? '2d' : 'none');
  if (mode === 'none') { if (tree) { api.xmas = 'none'; tree.none(); } else document.documentElement.classList.add('no-gl'); return; }

  // ---------- Logo-Geometrie (aus assets/brand/xyntal-mark.svg, viewBox 512) ----------
  // Linie B: lila → blau (liegt oben).  Linie A: blau → cyan (hat die Lücke, wo B kreuzt).
  var CURVE_B = [[140, 372], [212, 212], [372, 140]];
  var CURVE_A = [[140, 140], [300, 212], [372, 372]];
  // Farben „Tinte & Signal“: Linie B Türkis (#5FB3A9 → #8CCFC6), Linie A Papier, kein reines Weiß (#EDE8DD → #D9D2C2)
  var OR1 = [0.37, 0.70, 0.66], OR2 = [0.55, 0.81, 0.78], PA = [0.93, 0.91, 0.87], SB = [0.85, 0.82, 0.76];
  // Helles Design (html[data-theme="light"], session-share.js): dunkles Türkis und Tinte, normal gemischt statt Licht addiert
  var OR1L = [0.12, 0.43, 0.39], OR2L = [0.18, 0.51, 0.47], PAL = [0.08, 0.08, 0.075], SBL = [0.24, 0.235, 0.22];
  function isLight() { return document.documentElement.getAttribute('data-theme') === 'light'; }

  function bez(c, t) {
    var u = 1 - t;
    return [u * u * c[0][0] + 2 * u * t * c[1][0] + t * t * c[2][0], u * u * c[0][1] + 2 * u * t * c[1][1] + t * t * c[2][1]];
  }
  function bezN(c, t) { // Normale
    var dx = 2 * (1 - t) * (c[1][0] - c[0][0]) + 2 * t * (c[2][0] - c[1][0]);
    var dy = 2 * (1 - t) * (c[1][1] - c[0][1]) + 2 * t * (c[2][1] - c[1][1]);
    var l = Math.hypot(dx, dy) || 1; return [-dy / l, dx / l];
  }
  var B_SAMPLES = []; for (var k = 0; k <= 80; k++) B_SAMPLES.push(bez(CURVE_B, k / 80));
  function distToB(x, y) { var m = 1e9; for (var i = 0; i < B_SAMPLES.length; i++) { var d = Math.hypot(x - B_SAMPLES[i][0], y - B_SAMPLES[i][1]); if (d < m) m = d; } return m; }
  function mix3(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }
  function gauss() { return (Math.random() + Math.random() + Math.random() - 1.5) / 1.5; }

  // ---------- Punkte ----------
  // Der 2D-Ersatz bekommt weniger Punkte, dafür etwas größere: so bleibt er flüssig und das Logo gleich dicht.
  var N_MARK = mode === 'gl' ? (small ? 4200 : 11000) : (small ? 2600 : 5200);
  var N_DUST = small ? 90 : 220;
  if (tree) { var tc = tree.counts(mode, phone); N_MARK = tc.mark; N_DUST = tc.dust; }
  var N = N_MARK + N_DUST;
  var unit = new Float32Array(N * 2);   // Platz im Logo-Raum (-0.5..0.5) bzw. Staub im Bild (0..1)
  var home = new Float32Array(N * 2), pos = new Float32Array(N * 3), vel = new Float32Array(N * 2);
  var col = new Float32Array(N * 3), meta = new Float32Array(N * 2), phase = new Float32Array(N);
  var css = new Array(N);               // Farbe als CSS-Text, nur für den 2D-Zeichner
  var kind = new Uint8Array(N), kt = new Float32Array(N);   // 0 Linie A, 1 Linie B, 2 Staub; Lage auf der Linie (für den Farbwechsel)

  (function build() {
    var i = 0;
    while (i < N_MARK) {
      var onB = Math.random() < 0.5, c = onB ? CURVE_B : CURVE_A;
      var t = Math.random();
      var p = bez(c, t), n = bezN(c, t);
      var halo = Math.random() < 0.14;                    // ein Teil streut als Lichthof
      var off = halo ? gauss() * 44 : (Math.random() + Math.random() - 1) * 31;   // Dreiecksverteilung: Kern dichter, Rand weicher
      if (!halo && (t < 0.04 || t > 0.96)) {              // Kappe: Punkt im Halbkreis verteilen
        var a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * 30;
        p = bez(c, t < 0.5 ? 0 : 1); p[0] += Math.cos(a) * r; p[1] += Math.sin(a) * r; off = 0;
      }
      var x = p[0] + n[0] * off, y = p[1] + n[1] * off;
      if (!onB && !halo && distToB(x, y) < 48) continue;  // Lücke in Linie A
      unit[i * 2] = (x - 256) / 312; unit[i * 2 + 1] = (y - 256) / 312;
      kind[i] = onB ? 1 : 0; kt[i] = t;
      meta[i * 2] = halo ? 1.2 + Math.random() * 1.0 : 1.3 + Math.random() * 1.9;
      meta[i * 2 + 1] = halo ? Math.random() * 0.3 : 0.3 + Math.random() * 0.7;
      phase[i] = Math.random() * 6.283;
      i++;
    }
    for (; i < N; i++) {                                    // Staub im ganzen Bild
      unit[i * 2] = Math.random(); unit[i * 2 + 1] = Math.random();
      kind[i] = 2; kt[i] = Math.random();
      meta[i * 2] = 1 + Math.random() * 1.1; meta[i * 2 + 1] = Math.random() * 0.2;
      phase[i] = Math.random() * 6.283;
    }
    paint();
  })();
  // ---------- Weitere Zeichen: dieselben Punkte, andere Plätze ----------
  // Je Zeichen ein Test, ob ein Punkt (Fläche 512) zur dunklen (0) oder türkisen (1) Hälfte gehört.
  function person(x, y, mid) { return Math.hypot(x - mid, y - 160) < 50 || (y < 396 && Math.hypot((x - mid) / 88, (y - 396) / 160) < 1); }
  function nearLine(x, y, x1, y1, x2, y2, r) {
    var dx = x2 - x1, dy = y2 - y1, t = Math.min(1, Math.max(0, ((x - x1) * dx + (y - y1) * dy) / (dx * dx + dy * dy)));
    return Math.hypot(x - x1 - t * dx, y - y1 - t * dy) < r;
  }
  function keyhole(x, y, grow) { return Math.hypot(x - 256, y - 325) < 24 + grow || nearLine(x, y, 256, 325, 256, 372, 11 + grow); }
  var SHAPES = [unit].concat(tree ? [] : [
    function (x, y, teal) { return person(x, y, teal ? 352 : 160); },
    function (x, y, teal) {
      if (teal) return Math.hypot(Math.max(Math.abs(x - 256) - 100, 0), Math.max(Math.abs(y - 343) - 57, 0)) < 40 && !keyhole(x, y, 8);
      return y < 238 && Math.abs((y < 202 ? Math.hypot(x - 256, y - 202) : Math.abs(x - 256)) - 78) < 20;
    },
    function (x, y, teal) {
      if (teal) return nearLine(x, y, 186, 262, 238, 314, 20) || nearLine(x, y, 238, 314, 334, 206, 20);
      return Math.abs(Math.hypot(x - 256, y - 256) - 168) < 16;
    }
  ].map(function (test) {
    var u = unit.slice();
    for (var i = 0; i < N_MARK; i++) {
      var x, y;
      do { x = 60 + Math.random() * 392; y = 60 + Math.random() * 392; } while (!test(x, y, kind[i]));
      var halo = Math.random() < 0.1 ? 34 : 0;
      u[i * 2] = (x + gauss() * halo - 256) / 400; u[i * 2 + 1] = (y + gauss() * halo - 262) / 400;
    }
    return u;
  }));
  var HOLD = 5;   // Sekunden je Zeichen
  var shape = 0;

  function paint() { // Farben je Design; der Lichtbaum (Weihnachten) färbt selbst
    var L = isLight();
    for (var i = 0; i < N; i++) {
      var t = kt[i], cc;
      if (kind[i] === 1) cc = L ? mix3(OR1L, OR2L, t) : mix3(OR1, OR2, t);
      else if (kind[i] === 0) cc = L ? mix3(PAL, SBL, t) : mix3(PA, SB, t);
      else { var g = L ? 0.80 + t * 0.06 : 0.4 + t * 0.2; cc = [g, g * 0.99, L ? g * 0.96 : g + 0.1]; }   // Staub: im Hellen kaum dunkler als Papier
      col[i * 3] = cc[0]; col[i * 3 + 1] = cc[1]; col[i * 3 + 2] = cc[2];
      css[i] = 'rgb(' + Math.round(cc[0] * 255) + ',' + Math.round(cc[1] * 255) + ',' + Math.round(cc[2] * 255) + ')';
    }
  }
  window.addEventListener('xyntal:theme', function () {
    if (!tree) { paint(); if (gl && bCol) { gl.bindBuffer(gl.ARRAY_BUFFER, bCol); gl.bufferSubData(gl.ARRAY_BUFFER, 0, col); } }
    if (!running && (gl || ctx)) { try { draw(); } catch (e) {} }
  });

  var look = tree ? new Float32Array(N * 2).fill(1) : null, bLook = null, bCol = null;
  function uploadGL() {
    var buf = function (data, usage, l, size) { var b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, usage); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, size, gl.FLOAT, false, 0, 0); return b; };
    bCol = buf(col, tree ? gl.DYNAMIC_DRAW : gl.STATIC_DRAW, loc.col, 3);
    buf(meta, gl.STATIC_DRAW, loc.meta, 2);
    bPos = buf(pos, gl.DYNAMIC_DRAW, loc.pos, 3);
    if (tree) bLook = buf(look, gl.DYNAMIC_DRAW, loc.look, 2);
    else if (loc.look >= 0) { gl.disableVertexAttribArray(loc.look); gl.vertexAttrib2f(loc.look, 1, 1); }   // X: Faktor fest 1
  }
  if (mode === 'gl') uploadGL();

  // ---------- Größe und Platz des Logos ----------
  var W = 0, H = 0, dpr = 1, cx = 0, cy = 0, size = 0, placed = false;
  function place() {
    var u = SHAPES[shape];
    for (var i = 0; i < N_MARK; i++) { home[i * 2] = cx + u[i * 2] * size; home[i * 2 + 1] = cy + u[i * 2 + 1] * size; }
  }
  function layout() {
    var r = hero.getBoundingClientRect();
    W = Math.max(1, r.width); H = Math.max(1, r.height);
    dpr = Math.min(window.devicePixelRatio || 1, mode === 'gl' ? 2 : 1.5);
    if (scene && scene.dprMax) dpr = Math.min(dpr, scene.dprMax);   // Lichtbaum gedrosselt: geringere Auflösung
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    small = W <= 760;
    if (small) { size = Math.min(W * 0.92, H * 0.46); cx = W * 0.56; cy = 84 + size * 0.52; }
    else { size = Math.min(H * 0.76, W * 0.46); cx = W * 0.75; cy = H * 0.44; }
    place();
    for (var i = 0; i < N; i++) {
      if (i >= N_MARK) { home[i * 2] = unit[i * 2] * W; home[i * 2 + 1] = unit[i * 2 + 1] * H; }
      if (!placed) {       // Start: verstreut (oder gleich am Platz in der ruhigen Fassung)
        if (calm) { pos[i * 3] = home[i * 2]; pos[i * 3 + 1] = home[i * 2 + 1]; }
        else {
          var a = Math.random() * 6.283, d = (0.35 + Math.random() * 0.9) * Math.max(W, H);
          pos[i * 3] = home[i * 2] + Math.cos(a) * d * (i < N_MARK ? 1 : 0.1);
          pos[i * 3 + 1] = home[i * 2 + 1] + Math.sin(a) * d * (i < N_MARK ? 1 : 0.1);
        }
      }
    }
    var initial = !placed;
    placed = true;
    if (scene) scene.layout(W, H, dpr, initial);
    if (mode === 'gl') {
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform2f(loc.res, W, H); gl.uniform2f(loc.center, cx, cy); gl.uniform1f(loc.dpr, dpr);
    }
  }

  // ---------- Zeiger ----------
  var ptr = { x: -9999, y: -9999, on: false, last: 0 };
  function onMove(e) {
    var r = canvas.getBoundingClientRect();
    ptr.x = e.clientX - r.left; ptr.y = e.clientY - r.top; ptr.on = true; ptr.last = performance.now();
  }
  hero.addEventListener('pointermove', onMove, { passive: true });
  hero.addEventListener('pointerdown', onMove, { passive: true });
  // Zeiger weg (Hero oder Fenster verlassen, Fenster ohne Fokus): Punkte federn zurück
  function ptrOff() { ptr.on = false; }
  hero.addEventListener('pointerleave', ptrOff);
  hero.addEventListener('pointercancel', ptrOff);
  window.addEventListener('blur', ptrOff);
  document.documentElement.addEventListener('mouseleave', ptrOff);

  // ---------- Lichtbaum (nur im Weihnachtszeitraum) ----------
  var scene = tree ? tree.create({ mode: mode, phone: phone, calm: calm, N: N, nMark: N_MARK, hero: hero, canvas: canvas,
    home: home, pos: pos, vel: vel, col: col, meta: meta, look: look, css: css, ptr: ptr }) : null;
  if (scene) api.xmas = 'tree';

  // ---------- Zeichnen ----------
  var running = false, started = false, visible = true, fade = 0, spread = 0, raf = 0, t0 = 0, retry = 0;
  function drawGL() {
    gl.uniform1f(loc.spread, scene ? 0 : spread); gl.uniform1f(loc.fade, fade);
    gl.bindBuffer(gl.ARRAY_BUFFER, bPos); gl.bufferSubData(gl.ARRAY_BUFFER, 0, pos);
    if (scene) {
      gl.bindBuffer(gl.ARRAY_BUFFER, bLook); gl.bufferSubData(gl.ARRAY_BUFFER, 0, look);
      if (scene.colDirty) { gl.bindBuffer(gl.ARRAY_BUFFER, bCol); gl.bufferSubData(gl.ARRAY_BUFFER, 0, col); scene.colDirty = false; }
    }
    if (isLight()) gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); else gl.blendFunc(gl.ONE, gl.ONE);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.POINTS, 0, scene ? scene.nDraw : N);
  }
  // Lichtbaum auf 2D: Faktoren aus look, ab halbem Weg weiche Lichtpunkte (scene.sprites), kein spread (macht die Erweiterung)
  function draw2DTree() {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.clearRect(0, 0, W, H);
    ctx.globalCompositeOperation = isLight() ? 'source-over' : 'lighter';
    if (fade <= 0.004) return;
    var n = scene.nDraw, mp = scene.mp, si = scene.si, spr = scene.sprites;
    for (var i = 0; i < n; i++) {
      var j = i * 3, m = i * 2, rnd = meta[m + 1], e = pos[j + 2];
      var a = fade * (0.5 + 0.6 * rnd) * (1 + e) * look[m];
      if (a < 0.01) continue;
      var s = meta[m] * (1 + e * 1.6) * 0.95 * look[m + 1];
      ctx.globalAlpha = a > 1 ? 1 : a;
      if (mp[i] >= 0.5 || e > 0.45) { var r = s * 1.25; ctx.drawImage(spr[e > 0.45 ? 2 : si[i]], pos[j] - r, pos[j + 1] - r, r * 2, r * 2); }   // weicher Lichtpunkt
      else { ctx.fillStyle = css[i]; ctx.fillRect(pos[j] - s / 2, pos[j + 1] - s / 2, s, s); }                                            // noch X: wie das X
    }
    ctx.globalAlpha = 1;
  }
  function draw2D() {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.clearRect(0, 0, W, H);
    ctx.globalCompositeOperation = isLight() ? 'source-over' : 'lighter';   // Licht addiert sich (im Hellen normal gemischt)
    var spark = isLight() ? '#141413' : '#EDE8DD';
    var dim = fade * (1 - spread * 0.85);
    if (dim <= 0.004) return;
    for (var i = 0; i < N; i++) {
      var j = i * 3, m = i * 2, rnd = meta[m + 1], e = pos[j + 2];
      var k = 1 + spread * (0.25 + rnd * 2.2);
      var s = meta[m] * (1 + e * 1.6) * 0.95;
      ctx.globalAlpha = Math.min(1, dim * (0.5 + 0.6 * rnd) * (1 + e));
      ctx.fillStyle = e > 0.45 ? spark : css[i];
      ctx.fillRect(cx + (pos[j] - cx) * k - s / 2, cy + (pos[j + 1] - cy) * k - s / 2, s, s);
    }
    ctx.globalAlpha = 1;
  }
  function draw() {
    if (mode === 'gl') drawGL(); else if (scene) draw2DTree(); else draw2D();
    if (scene) scene.drawFx();
  }

  // Bildrate begrenzen: Lichtbaum auf dem 2D-Canvas (Handy) 30/s – er dreht sich langsam, sieht gleich aus und kostet
  // die halbe Arbeit; sonst höchstens 60/s (120/144-Hz-Bildschirme rechneten sonst doppelt so viele Punkte)
  // Beim Scrollen bekommt das Scrollen die Rechenzeit: Bild bleibt stehen, 300 ms nach dem letzten Scrollen geht es weiter
  // (Lücke > 250 ms: die Bildraten-Messung des Lichtbaums verwirft das Fenster, also keine falsche Drosselung)
  var lastDraw = 0, scrollAt = -1e9;
  window.addEventListener('scroll', function () { scrollAt = performance.now(); }, { passive: true });
  // Nach dem Einflug und ohne Zeiger treibt nur der stille Störer langsam durchs Logo: 30 Bilder/s reichen dafür
  // (halbiert die Leerlauf-Last); sim() gleicht die größeren Zeitschritte aus. Mit Zeiger wieder 60/s.
  function frameStep(now) {
    if (scene && mode === '2d') return 1000 / 30;
    if (scene) return 1000 / 60;
    return (now - t0 > 3000 && (!ptr.on || now - ptr.last > 2600)) ? 1000 / 30 : 1000 / 60;
  }
  function frame(now) {
    raf = 0;
    if (!running) return;
    if (now - scrollAt < 300 || (lastDraw && now - lastDraw < frameStep(now) * 0.8)) { raf = requestAnimationFrame(frame); return; }
    // Zeitmaß der Federn: 1 = ein Bild bei 60/s; bei 30/s doppelt so große Schritte (statt doppelt rechnen),
    // damit Einflug und Nachziehen gleich schnell bleiben – höchstens 2
    var steps = lastDraw ? Math.min(2, Math.max(1, (now - lastDraw) * 0.06)) : 1;
    lastDraw = now;
    if (scene && scene.relayout) { scene.relayout = false; layout(); }   // Drosselstufe mit anderer Auflösung
    sim(now, steps);
    // Lichtbaum auch auf der niedrigsten Stufe zu langsam: sauberes Ruhebild (nie mitten in der Bewegung einfrieren),
    // nach scene.retryMs (verdoppelt sich) oder beim Zurückkommen auf Tab/Hero neuer Versuch
    if (scene && scene.halt) {
      scene.rest(); draw(); stop();
      clearTimeout(retry); retry = setTimeout(play, scene.retryMs); scene.retryMs = Math.min(scene.retryMs * 2, 480000);
      return;
    }
    draw();
    raf = requestAnimationFrame(frame);
  }
  function sim(now, steps) {
    var t = (now - t0) / 1000;
    fade = scene ? scene.fadeAt(t) : fade + (1 - fade) * 0.04;
    var turn = Math.floor(Math.max(0, t) / HOLD) % SHAPES.length;
    if (turn !== shape) { shape = turn; place(); }
    if (scene) scene.frame(t, now);   // Baum-Ziele, Faktoren, Farben
    // Ohne Zeiger wandert ein stiller Störer durchs Logo, damit das Bild lebt.
    var px = ptr.x, py = ptr.y, R = small ? 90 : 150, force = 7;
    if (scene) { R = scene.ptrR; force = scene.ptrF; if (!ptr.on || now - ptr.last > 2600) { px = -9999; py = -9999; } }
    else if (!ptr.on || now - ptr.last > 2600) {
      px = cx + Math.cos(t * 0.45) * size * 0.34; py = cy + Math.sin(t * 0.62) * size * 0.34; R *= 0.75; force = 3;
    }
    var R2 = R * R, k = t < 2.4 ? 0.010 + t * 0.006 : 0.024;   // Feder zieht beim Zusammenfinden langsam an
    var s = steps || 1, ks = k * s, damp = s === 1 ? 0.86 : Math.pow(0.86, s), glow = s === 1 ? 0.2 : 1 - Math.pow(0.8, s);
    var nSim = scene ? scene.nDraw : N;
    for (var i = 0; i < nSim; i++) {
      var j = i * 3, h = i * 2;
      var hx = home[h] + Math.cos(t * 0.7 + phase[i]) * 1.6, hy = home[h + 1] + Math.sin(t * 0.9 + phase[i]) * 1.6;
      var x = pos[j], y = pos[j + 1], vx = vel[h], vy = vel[h + 1];
      vx += (hx - x) * ks; vy += (hy - y) * ks;
      var dx = x - px, dy = y - py, d2 = dx * dx + dy * dy;
      if (d2 < R2) {
        var d = Math.sqrt(d2) + 0.001, f = (1 - d / R); f = f * f * force * s;
        vx += (dx / d) * f - (dy / d) * f * 0.35; vy += (dy / d) * f + (dx / d) * f * 0.35;   // weg + leichter Wirbel
      }
      vx *= damp; vy *= damp;
      pos[j] = x + vx * s; pos[j + 1] = y + vy * s; vel[h] = vx; vel[h + 1] = vy;
      var e = Math.min(1, (Math.abs(vx) + Math.abs(vy)) * 0.11);
      pos[j + 2] += (e - pos[j + 2]) * glow;
    }
  }
  function play() {
    if (started && visible && !document.hidden && !calm && !raf) {
      clearTimeout(retry);
      if (scene) scene.wake();   // Messung neu beginnen, aus dem Standbild eine Stufe hoch
      lastDraw = 0;
      running = true; raf = requestAnimationFrame(frame);
    }
  }
  function stop() { running = false; if (raf) { cancelAnimationFrame(raf); raf = 0; } }

  layout();
  function still() { fade = 1; if (scene) scene.frame(99, performance.now()); draw(); }
  var rz; window.addEventListener('resize', function () { clearTimeout(rz); rz = setTimeout(function () { layout(); if (calm) still(); }, 120); });
  if (scene && document.fonts && document.fonts.ready) document.fonts.ready.then(function () { layout(); if (calm) still(); });
  if ('IntersectionObserver' in window) new IntersectionObserver(function (en) { visible = en[0].isIntersecting; visible ? play() : stop(); }).observe(hero);
  document.addEventListener('visibilitychange', function () { if (document.hidden) { ptr.on = false; stop(); } else play(); });

  // Geht der WebGL-Kontext verloren (Treiber, Energiesparen), läuft die Animation auf 2D weiter.
  if (mode === 'gl') canvas.addEventListener('webglcontextlost', function (e) {
    e.preventDefault(); stop();
    if (init2D()) { mode = api.mode = '2d'; if (scene) scene.setCanvas(canvas); layout(); if (calm) still(); else play(); }
    else { api.ok = false; document.documentElement.classList.add('no-gl'); }
  });

  api.ok = true; api.mode = mode;
  api.start = function () { if (started) return; started = true; t0 = performance.now(); if (calm) still(); else play(); };
  api.spread = function (p) { spread = p; if (scene) scene.spread(p); };
  if (scene) api.xmas = 'tree';
  if (wanted) api.start();
  // Nur zum Prüfen: rechnet n Schritte am Stück (z. B. wenn der Tab im Hintergrund gedrosselt ist).
  api.settle = function (n) { var now = performance.now(); for (var i = 0; i < (n || 200); i++) sim(now + i * 16); draw(); };
})();
