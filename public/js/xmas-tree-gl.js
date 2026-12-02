/* ==========================================================================
   Xyntal · Lichtbaum (Weihnachtszeitraum) – Erweiterung für js/hero-gl.js

   Wird nur geladen, wenn js/neu-boot.js die Klasse „xmas-hero“ gesetzt hat (js/hero-gl.js lädt diese
   Datei nach und startet sich danach neu). Der Punkt-Antrieb (Federn, Zeiger, Pause, spread(), Zeichnen
   der Punkte mit WebGL bzw. 2D) bleibt in hero-gl.js; hier stehen nur die Ziele der Punkte und der Rest:

   - Baum: Kegel mit 7 Etagen (Radius springt je Etage 12 % nach außen), Nadeln Salbei, zwei goldene
     Lichtspiralen (je 5,5 Umläufe), dreht sich (1 Umdrehung / 28 s), Kamera 8° von oben, Abstand 3,2 × Höhe,
     Rückseite 45 % Deckkraft und 70 % Größe.
   - Eintritt (Wunsch: ruhig laden, kein Hineinzoomen): kein X, kein Einfliegen. Der Baum steht schon an seinem
     Platz und blendet in 900 ms ein (Punkte kommen 5 px von unten), Stern-Schein ab 300 ms, Geschenke ab 500 ms
     (Ereignis), Kugeln ab 600 ms. Gilt für Desktop, Handy und jeden Besuch.
   - Zweite Ebene (eigener 2D-Canvas über den Punkten): Bodenschein, Kugeln, Stern mit Strahlen, Funken.
   - Lesbarkeit: Punkte in den Zeilen der Überschrift auf 35 % gedimmt.
   - Drosselung (Bildrate je 2 s gemessen): Ein Fenster zählt nur, wenn das Dokument sichtbar war, der Hero im Bild
     lag und kein Einzelbild länger als 250 ms dauerte (Hintergrund, Pause, Scroll-Ruckler). „Schlecht“ heißt unter
     40 fps UND unter 70 % der besten gemessenen Rate (Bildschirmrate). Erst 2 schlechte Fenster in Folge senken
     eine Stufe: 1 halbe Punkte, keine Funken · 2 dazu Auflösung 1× · 3 Viertel der Punkte · 4 Standbild (sauberes
     Ruhebild wie bei reduzierter Bewegung, nie verwirbelte Punkte). Gute Fenster (ab 85 % der Rate) heben die
     Stufe wieder, ebenso das Zurückkommen auf Tab/Hero (scene.wake) und ein Neuversuch nach 30 s (verdoppelt sich).

   Ereignisse an xmas.js (document, „xmas:tree“): { phase: "layout", bx, by, r0, ht, phone } (Fuß des Baums
   im Hero), { phase: "gifts" } (Geschenke einblenden), { phase: "none" } (kein Baum möglich: SVG-Ersatz).
   Stand auch in window.XyHero.tree = { layout, gifts }.
   ========================================================================== */
(function () {
  'use strict';
  var root = document.documentElement;
  if (!root.classList.contains('xmas-hero')) return;

  var TAU = Math.PI * 2, DEG = Math.PI / 180;
  var GOLD = [0.949, 0.784, 0.475], SAGE = [0.549, 0.812, 0.776];
  var COUNTS = { gl: [7000, 2600], '2d': [2800, 1000], phone: [1000, 520] };   // Nadeln, Spirale

  function clamp(x, a, b) { return x < a ? a : x > b ? b : x; }
  function eout(x) { x = clamp(x, 0, 1); return 1 - Math.pow(1 - x, 3); }
  function gauss() { return (Math.random() + Math.random() + Math.random() - 1.5) / 1.5; }
  function state() { var h = window.XyHero || {}; if (!h.tree) h.tree = {}; return h.tree; }
  function emit(detail) {
    var s = state();
    if (detail.phase === 'layout') s.layout = detail;
    if (detail.phase === 'gifts') s.gifts = true;
    if (detail.phase === 'none') s.none = true;
    try { document.dispatchEvent(new CustomEvent('xmas:tree', { detail: detail })); } catch (e) { /* alte Browser */ }
  }
  // Radius-Profil: 7 Etagen, je Etage nach unten 12 % weiter (Tannen-Silhouette); h = 0 Fuß, 1 Spitze
  function prof(h) {
    var u = (1 - h) * 7, f = u - Math.floor(Math.min(u, 6.999));
    return (1 - h) * (1 + 0.12 * f) / 1.12;
  }
  function sprite(size, paint) { var c = document.createElement('canvas'); c.width = c.height = size; paint(c.getContext('2d'), size / 2); return c; }

  window.XyXmasTree = {
    counts: function (mode, phone) {
      var c = phone ? COUNTS.phone : (COUNTS[mode] || COUNTS['2d']);
      return { mark: c[0] + c[1], dust: phone ? 0 : 220 };
    },
    none: function () { root.classList.add('xmas-tree-none'); emit({ phase: 'none' }); },

    create: function (env) {
      var N = env.N, nM = env.nMark, phone = env.phone, calm = env.calm, hero = env.hero;
      var home = env.home, pos = env.pos, vel = env.vel, col = env.col, meta = env.meta, look = env.look, css = env.css, ptr = env.ptr;
      var counts = phone ? COUNTS.phone : (COUNTS[env.mode] || COUNTS['2d']);
      var S = counts[1];
      var T_STAR = calm ? 0 : 0.3, T_GIFTS = calm ? 0 : 0.5, T_BALLS = calm ? 0 : 0.6, T_FADE = 0.9;

      // ---------- Baumplätze ----------
      var kind = new Uint8Array(nM), hh = new Float32Array(nM), ang = new Float32Array(nM), rad = new Float32Array(nM);
      var sz = new Float32Array(nM), al = new Float32Array(nM), sp = new Float32Array(nM), up = new Float32Array(nM);
      var twP = new Float32Array(nM), twPh = new Float32Array(nM);
      var mp = new Float32Array(N), css2 = new Array(N);
      var tcss = { s: 'rgb(140,207,198)', g: 'rgb(242,200,121)' };
      // Lichtspirale bis direkt unter den Stern: Winkel 5,5 Umläufe × h^1,35 (oben engere Umläufe); Punkte mit festem
      // Abstand entlang der Kurve (Bogenlänge, in Einheiten der Baumhöhe), damit sie oben weder ausdünnen noch
      // verklumpen. Über der Spitze ein kurzes senkrechtes Stück bis 5 px unter den Sternkern (STAR_UP − 5 px).
      var STAR_UP = phone ? 6 : 10, STUB = STAR_UP - 5, HT_NOM = phone ? 190 : 560;
      var spAng = function (h) { return 5.5 * TAU * Math.pow(h, 1.35); };
      var ARC = new Float32Array(2001), ARC_H = 2000, px0 = 0.36 * 1.04, py0 = 0, pz0 = 0;
      for (var q = 0; q <= ARC_H; q++) {
        var hq = q / ARC_H, rq = 0.36 * prof(hq) * 1.04, aq = spAng(hq);
        var xq = rq * Math.cos(aq), zq = rq * Math.sin(aq);
        ARC[q] = q ? ARC[q - 1] + Math.hypot(xq - px0, hq - py0, zq - pz0) : 0;
        px0 = xq; py0 = hq; pz0 = zq;
      }
      var L_CONE = ARC[ARC_H], L_ALL = L_CONE + STUB / HT_NOM;
      var arcH = function (L) {   // Bogenlänge → Höhe (binäre Suche in der Tabelle)
        var lo = 0, hi = ARC_H;
        while (hi - lo > 1) { var mid = (lo + hi) >> 1; if (ARC[mid] < L) lo = mid; else hi = mid; }
        var f = (L - ARC[lo]) / ((ARC[hi] - ARC[lo]) || 1);
        return (lo + f) / ARC_H;
      };
      var j = 0, perStrand = Math.ceil(S / 2);
      var vdc = function (k) { var v = 0, f = 0.5; while (k) { if (k & 1) v += f; k >>= 1; f *= 0.5; } return v; };
      for (var i = 0; i < nM; i++) {
        // Spiralpunkte gleichmäßig zwischen die Nadeln gestreut: die erste Hälfte der Liste ist ein gutes Abbild des Ganzen
        var isS = Math.floor((i + 1) * S / nM) > Math.floor(i * S / nM);
        up[i] = Math.random();
        if (isS) {
          // Reihenfolge nach van der Corput: Jeder Anfang der Liste deckt die ganze Spirale ab. (Vorher lief die Liste
          // von unten nach oben – bei der Drosselung auf halbe Punkte fehlte deshalb die obere Hälfte der Spirale.)
          var u = (vdc(Math.floor(j / 2)) + Math.random() / perStrand) % 1, strand = j % 2, L = u * L_ALL; j++;
          // hh > 1: Stück über der Spitze (1 + Anteil von STUB), Radius 0
          var hs = L <= L_CONE ? arcH(L) : 1 + (L - L_CONE) / (L_ALL - L_CONE || 1);
          kind[i] = 1; hh[i] = hs; sp[i] = u;
          ang[i] = strand * Math.PI + spAng(Math.min(hs, 1)) + gauss() * 0.03;
          rad[i] = 1.04 + gauss() * 0.02;
          sz[i] = phone ? 1.6 + Math.random() * 1.0 : 1.8 + Math.random() * 1.4;
          al[i] = 0.9;
          if (Math.random() < 0.06) { twP[i] = 1.2 + Math.random() * 1.2; twPh[i] = Math.random() * TAU; }
          css2[i] = tcss.g;
        } else {
          kind[i] = 0; hh[i] = 1 - Math.sqrt(Math.random());       // Fläche nimmt nach unten zu
          ang[i] = Math.random() * TAU;
          rad[i] = 1 - Math.abs(gauss()) * 0.22;                    // am Rand dichter
          // Etwas kräftiger als die Vorgabe (.35–.6 / 1,2–2,4 px): sonst trägt nur die Spirale den Baum
          sz[i] = phone ? 1.3 + Math.random() * 0.9 : 1.4 + Math.random() * 1.4;
          al[i] = 0.45 + Math.random() * 0.3;
          css2[i] = tcss.s;
        }
      }
      for (i = nM; i < N; i++) css2[i] = css[i];
      // Baumfarben gleich von Anfang an (kein X)
      for (i = 0; i < nM; i++) { var cc = kind[i] ? GOLD : SAGE; col[i * 3] = cc[0]; col[i * 3 + 1] = cc[1]; col[i * 3 + 2] = cc[2]; mp[i] = 1; }

      // Kugeln (24, Handy 14): Rot, jede dritte Gold #F2C879; gehen ab T_BALLS je 200 ms an, zufällig über 600 ms
      var NB = phone ? 14 : 24, balls = [];
      for (i = 0; i < NB; i++) balls.push({ h: 0.08 + 0.8 * ((i + Math.random()) / NB), a: Math.random() * TAU, s: phone ? 5 + Math.random() * 2 : 6 + Math.random() * 3, c: i % 3 === 2 ? 1 : 0, on: T_BALLS + Math.random() * 0.6, ph: Math.random() * TAU });
      // Funken (40/20/12) steigen vom Stern auf
      var NS = phone ? 12 : env.mode === 'gl' ? 40 : 20, sparks = [];
      for (i = 0; i < NS; i++) sparks.push({ x: 0, y: 0, age: -Math.random() * 3, s: 1.5 + Math.random(), vx: (Math.random() - 0.5) * 8 });

      // ---------- Zweite Ebene ----------
      var fx = document.createElement('canvas');
      fx.className = 'xmas-tree-fx';
      fx.setAttribute('aria-hidden', 'true');
      fx.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;z-index:0;pointer-events:none';
      var canvas = env.canvas;
      if (canvas.parentNode) canvas.parentNode.insertBefore(fx, canvas.nextSibling);
      var g = fx.getContext('2d');
      var BALL = [sprite(64, function (x, m) {
        var r = x.createRadialGradient(m, m, 0, m, m, m);
        r.addColorStop(0, 'rgba(255,226,214,1)'); r.addColorStop(0.12, 'rgba(236,104,90,1)'); r.addColorStop(0.3, 'rgba(224,87,74,.18)'); r.addColorStop(0.6, 'rgba(224,87,74,.08)'); r.addColorStop(1, 'rgba(224,87,74,0)');
        x.fillStyle = r; x.fillRect(0, 0, 2 * m, 2 * m);
      }), sprite(64, function (x, m) {
        var r = x.createRadialGradient(m, m, 0, m, m, m);
        r.addColorStop(0, 'rgba(255,246,230,1)'); r.addColorStop(0.12, 'rgba(242,200,121,1)'); r.addColorStop(0.3, 'rgba(242,200,121,.18)'); r.addColorStop(0.6, 'rgba(242,200,121,.07)'); r.addColorStop(1, 'rgba(242,200,121,0)');
        x.fillStyle = r; x.fillRect(0, 0, 2 * m, 2 * m);
      })];
      var DOT = sprite(16, function (x, m) {
        var r = x.createRadialGradient(m, m, 0, m, m, m);
        r.addColorStop(0, 'rgba(255,246,230,1)'); r.addColorStop(0.5, 'rgba(255,246,230,.6)'); r.addColorStop(1, 'rgba(255,246,230,0)');
        x.fillStyle = r; x.fillRect(0, 0, 2 * m, 2 * m);
      });
      // Strahl: senkrechter Verlauf Gold → durchsichtig (Länge 1 = 128 px, wird skaliert)
      var RAY = (function () { var c = document.createElement('canvas'); c.width = 8; c.height = 128; var x = c.getContext('2d'); var r = x.createLinearGradient(0, 128, 0, 0); r.addColorStop(0, 'rgba(242,200,121,1)'); r.addColorStop(1, 'rgba(242,200,121,0)'); x.fillStyle = r; x.beginPath(); x.moveTo(0, 128); x.lineTo(4, 0); x.lineTo(8, 128); x.fill(); return c; })();
      var CORE = sprite(64, function (x, m) {
        var r = x.createRadialGradient(m, m, 0, m, m, m);
        r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.16, 'rgba(255,255,255,1)'); r.addColorStop(0.35, 'rgba(242,200,121,.55)'); r.addColorStop(1, 'rgba(242,200,121,0)');
        x.fillStyle = r; x.fillRect(0, 0, 2 * m, 2 * m);
      });

      // ---------- Lage ----------
      var W = 1, H = 1, dpr = 1, bx = 0, by = 0, Ht = 1, R0 = 1, D = 1, rects = [];
      function layout(w, h, d, initial) {
        W = w; H = h; dpr = d;
        var hr = hero.getBoundingClientRect();
        if (!phone) {
          Ht = Math.min(0.72 * H, 560);
          bx = 0.8 * W;
          var foot = hero.querySelector('.hero__foot');
          by = (foot ? foot.getBoundingClientRect().top - hr.top : H * 0.85) - 40;
        } else {
          // Bühne 250 px über der ersten Textzeile (Platz reserviert css/neu.css: .hero::before)
          var first = null;
          for (var c = 0; c < hero.children.length; c++) { var el = hero.children[c]; if (!/^(canvas|svg)$/i.test(el.tagName) && !el.classList.contains('xmas-gifts')) { first = el; break; } }
          var stageTop = (first ? first.getBoundingClientRect().top - hr.top : 324) - 250;
          Ht = 190; bx = W / 2; by = stageTop + 30 + Ht;
        }
        R0 = 0.36 * Ht; D = 3.2 * Ht;
        fx.width = Math.round(W * dpr); fx.height = Math.round(H * dpr);
        rects = [];
        var ls = hero.querySelectorAll('.hero__l > span');
        for (var k = 0; k < ls.length; k++) { var r = ls[k].getBoundingClientRect(); rects.push([r.left - hr.left, r.top - hr.top, r.right - hr.left, r.bottom - hr.top]); }
        emit({ phase: 'layout', bx: bx, by: by, r0: R0, ht: Ht, phone: phone });
        // Start: Punkte gleich am Baumplatz (5 px tiefer, sie steigen beim Einblenden sanft hoch); kein X
        if (initial) { place(calm ? 99 : 0); for (i = 0; i < N; i++) { pos[i * 3] = home[i * 2]; pos[i * 3 + 1] = home[i * 2 + 1] + (calm || i >= nM ? 0 : 5); } }
      }
      function dimAt(x, y) {
        for (var k = 0; k < rects.length; k++) { var r = rects[k]; if (x > r[0] && x < r[2] && y > r[1] && y < r[3]) return 0.35; }
        return 1;
      }

      // ---------- Zustand ----------
      var phi = calm ? 20 * DEG : 0, spin = 0, tiltX = 0, tiltZ = 0, spr = 0, last = 0, tNow = 0;
      // Weiche Lichtpunkte für den 2D-Zeichner (statt Quadraten): Salbei, Gold, Weiß (angestoßen)
      var soft = function (rgb) { return sprite(32, function (x, m) { var r = x.createRadialGradient(m, m, 0, m, m, m); r.addColorStop(0, 'rgba(' + rgb + ',1)'); r.addColorStop(0.3, 'rgba(' + rgb + ',.85)'); r.addColorStop(0.62, 'rgba(' + rgb + ',.18)'); r.addColorStop(1, 'rgba(' + rgb + ',0)'); x.fillStyle = r; x.fillRect(0, 0, 2 * m, 2 * m); }); };
      var si = new Uint8Array(N);
      for (i = 0; i < nM; i++) si[i] = kind[i];
      for (i = nM; i < N; i++) { si[i] = 3; mp[i] = 1; }   // Staub: graue weiche Punkte
      var scene = { nDraw: N, colDirty: true, css2: css2, mp: mp, si: si, sprites: [soft('140,207,198'), soft('242,200,121'), soft('237,232,221'), soft('150,150,160')], ptrR: 120, ptrF: 4, halt: false, level: 0, dprMax: 0, relayout: false, retryMs: 30000 };
      var level = 0, win = null, giftsSent = false;
      // Drosselung: ref = beste gemessene Rate, bad/good = Fenster in Folge, upNeed = gute Fenster bis zum Hochstufen
      var ref = 0, bad = 0, good = 0, upNeed = 3, LV_STILL = 4;
      function drawCount(lv) { return lv >= 3 ? Math.floor(N / 4) : lv >= 1 ? Math.floor(N / 2) : N; }
      function heroInView() { var r = hero.getBoundingClientRect(); return r.bottom > 0 && r.top < (window.innerHeight || 1) && r.width > 0; }
      var cosP = 1, sinP = 0, cosR = 1, sinR = 0;

      // Projektion eines Baumpunkts (Radius r, Winkel a, Höhe y nach oben) auf den Bildschirm; out = [x, y, s, z]
      var out = [0, 0, 1, 0];
      function proj(r, a, y) {
        var x = r * Math.cos(a), z = r * Math.sin(a), ym = -Ht * 0.5;
        var dy = -y - ym, y1 = ym + dy * cosP - z * sinP, z1 = dy * sinP + z * cosP;
        var x2 = x * cosR - y1 * sinR, y2 = x * sinR + y1 * cosR, s = D / (D + z1);
        out[0] = bx + x2 * s; out[1] = by + y2 * s; out[2] = s; out[3] = z;
        return out;
      }
      // Ziele aller Baumpunkte zur Zeit t setzen (Drehung, Tiefe, Lichter)
      function place(t) {
        var upAmt = spr * 0.35 * Ht;
        for (var i = 0; i < nM; i++) {
          var h2 = i * 2, hf = hh[i];
          if (hf > 1) proj(0, 0, Ht + (hf - 1) * STUB + upAmt * up[i]);   // Spirale über der Spitze bis unter den Stern
          else proj(R0 * prof(hf) * rad[i], ang[i] + phi, hf * Ht + upAmt * up[i]);
          var sx = out[0], sy = out[1];
          home[h2] = sx; home[h2 + 1] = sy;
          // Tiefe: vorn 1, hinten 45 % Deckkraft / 70 % Größe
          var dn = clamp((out[3] / (R0 * 1.12) + 1) / 2, 0, 1), aD = 1 - 0.55 * dn, sD = (1 - 0.3 * dn) * out[2];
          var a2 = al[i] * aD;
          if (kind[i]) {
            a2 *= 1 + 0.3 * Math.sin(TAU * (t / 4 - sp[i] * 1.5));                       // Lauflicht die Spirale hinauf
            if (twP[i]) a2 *= 0.4 + 0.6 * (0.5 + 0.5 * Math.sin(TAU * t / twP[i] + twPh[i]));   // Funkeln
          }
          a2 *= dimAt(sx, sy);
          look[h2] = a2 / (0.5 + 0.6 * meta[h2 + 1]);
          look[h2 + 1] = sz[i] * sD / meta[h2];
        }
      }

      // ---------- Zeiger, Wischen (Handy) ----------
      var drag = null;
      if (phone && !calm) {
        canvas.style.touchAction = 'pan-y';
        hero.addEventListener('pointerdown', function (e) {
          if (e.pointerType === 'mouse') return;
          var r = hero.getBoundingClientRect(), y = e.clientY - r.top;
          if (y < by - Ht - 40 || y > by + 30) return;
          drag = { x: e.clientX, id: e.pointerId };
        }, { passive: true });
        hero.addEventListener('pointermove', function (e) {
          if (!drag || e.pointerId !== drag.id) return;
          var dx = e.clientX - drag.x; drag.x = e.clientX;
          spin = dx / (R0 * 1.4);
        }, { passive: true });
        var endDrag = function () { drag = null; };
        hero.addEventListener('pointerup', endDrag); hero.addEventListener('pointercancel', endDrag);
      }

      scene.layout = layout;
      scene.setCanvas = function (c) { canvas = c; if (c.parentNode && fx.parentNode !== c.parentNode) c.parentNode.insertBefore(fx, c.nextSibling); };
      scene.spread = function (p) { spr = clamp(p, 0, 1); };
      // Einblenden 0 → 1 in 900 ms (ease-out) statt der Rampe des X
      scene.fadeAt = function (t) { return calm ? 1 : eout(t / T_FADE); };
      scene.frame = function (t, now) {
        var gap = last ? now - last : 0, dt = last ? Math.min(0.05, gap / 1000) : 0.016;
        last = now; tNow = t;
        if (!calm) {
          phi += dt * TAU / 28 * (1 + 2 * spr) + spin;
          spin *= drag ? 0.6 : 0.94;
          var tz = 0, tx = 0;
          if (ptr.on && now - ptr.last < 2600) { tz = clamp((ptr.x - bx) / (W * 0.5), -1, 1) * 18 * DEG; tx = clamp((ptr.y - (by - Ht / 2)) / (H * 0.5), -1, 1) * 6 * DEG; }
          tiltZ += (tz - tiltZ) * 0.06; tiltX += (tx - tiltX) * 0.06;
        }
        var pitch = 8 * DEG + tiltX;
        cosP = Math.cos(pitch); sinP = Math.sin(pitch); cosR = Math.cos(-tiltZ * 0.5); sinR = Math.sin(-tiltZ * 0.5);
        place(calm ? 99 : t);
        if (calm) for (var i = 0; i < nM; i++) { pos[i * 3] = home[i * 2]; pos[i * 3 + 1] = home[i * 2 + 1]; pos[i * 3 + 2] = 0; }
        if (!giftsSent && (calm || t >= T_GIFTS)) { giftsSent = true; emit({ phase: 'gifts' }); }
        // Bildrate je 2 s messen (erst nach dem Eintritt); Fenster mit Pause, Hintergrund oder Hero außer Sicht verwerfen
        if (!calm && t > T_BALLS + 0.8) {
          if (gap > 250 || document.hidden) win = null;                    // Einzelbild zu lang: Fenster verwerfen, neu beginnen
          else if (!win) win = { t0: now, n: 0 };
          else {
            win.n++;
            if (now - win.t0 >= 2000) {
              var fps = win.n * 1000 / (now - win.t0); win = null;
              if (heroInView()) measured(fps);
            }
          }
        }
      };
      function setLevel(lv) {
        var before = scene.nDraw;
        level = scene.level = state().level = lv;   // state(): zum Prüfen von außen (XyHero.tree.level, .fps)
        scene.nDraw = lv >= LV_STILL ? N : drawCount(lv);
        // Wieder dazukommende Punkte: gleich auf ihren (aktuellen) Platz, ruhig – sie lagen still und alt
        for (var i = before; i < scene.nDraw; i++) { pos[i * 3] = home[i * 2]; pos[i * 3 + 1] = home[i * 2 + 1]; pos[i * 3 + 2] = 0; if (vel) { vel[i * 2] = 0; vel[i * 2 + 1] = 0; } }
        var cap = lv >= 2 ? 1 : 0;
        if (cap !== scene.dprMax) { scene.dprMax = cap; scene.relayout = true; }
        scene.halt = lv >= LV_STILL;
        bad = 0; good = 0; win = null;
      }
      function measured(fps) {
        scene.fps = state().fps = fps;
        if (fps > ref) ref = Math.min(fps, 240);
        if (fps < 40 && fps < 0.7 * ref) {
          good = 0;
          if (++bad >= 2) { setLevel(level + 1); upNeed = Math.min(upNeed * 2, 10); }   // nach jedem Absenken länger warten (höchstens 20 s)
        } else {
          bad = 0;
          if (level > 0 && fps >= 0.85 * ref && ++good >= upNeed) setLevel(level - 1);
        }
      }
      // Standbild: sauberes Ruhebild (alle Punkte am Platz, keine Energie), wie bei reduzierter Bewegung
      scene.rest = function () {
        for (var i = 0; i < N; i++) { pos[i * 3] = home[i * 2]; pos[i * 3 + 1] = home[i * 2 + 1]; pos[i * 3 + 2] = 0; if (vel) { vel[i * 2] = 0; vel[i * 2 + 1] = 0; } }
        win = null;
      };
      // Animation läuft (wieder) an (Tab sichtbar, Hero im Bild, Neuversuch): Messung neu, aus dem Standbild eine Stufe hoch
      scene.wake = function () {
        last = 0; win = null; bad = 0; good = 0;
        if (level >= LV_STILL) setLevel(LV_STILL - 1);
      };
      document.addEventListener('visibilitychange', function () { win = null; });
      // Zweite Ebene zeichnen: Bodenschein, Kugeln, Stern, Funken
      scene.drawFx = function () {
        var t = calm ? 99 : tNow;
        g.setTransform(dpr, 0, 0, dpr, 0, 0);
        g.globalCompositeOperation = 'source-over';
        g.clearRect(0, 0, W, H);
        g.globalCompositeOperation = 'lighter';
        var show = calm ? 1 : eout(t / T_FADE);
        // Bodenschein: Ellipse 1,1 × 0,25 Fußradius
        if (show > 0) {
          g.save(); g.translate(bx, by); g.scale(1.1 * R0, 0.25 * R0);
          var gr = g.createRadialGradient(0, 0, 0, 0, 0, 1);
          gr.addColorStop(0, 'rgba(242,200,121,' + (0.12 * show).toFixed(3) + ')'); gr.addColorStop(1, 'rgba(242,200,121,0)');
          g.fillStyle = gr; g.fillRect(-1, -1, 2, 2); g.restore();
        }
        // Kugeln mit Hof (1,8×), pulsieren 3 s
        for (var k = 0; k < balls.length; k++) {
          var b = balls[k], on = calm ? 1 : clamp((t - b.on) / 0.2, 0, 1);
          if (on <= 0) continue;
          var o = proj(R0 * prof(b.h) * 1.02, b.a + phi, b.h * Ht);
          var dn = clamp((o[3] / (R0 * 1.12) + 1) / 2, 0, 1);
          var pulse = calm ? 1 : 0.8 + 0.2 * (0.5 - 0.5 * Math.cos(TAU * t / 3 + b.ph));
          var s = b.s * 1.8 * (1 - 0.3 * dn) * o[2];
          g.globalAlpha = on * pulse * (1 - 0.55 * dn) * dimAt(o[0], o[1]);
          g.drawImage(BALL[b.c], o[0] - s, o[1] - s, s * 2, s * 2);
        }
        g.globalAlpha = 1;
        // Stern: zündet bei T_STAR (0 → 1,15 → 1 in 500 ms), Strahlen drehen 1×/60 s, Größe ±8 % in 2,4 s
        var st = calm ? 1 : eout((t - T_STAR) / 0.6);   // Stern-Schein zieht ruhig nach (keine Überhöhung)
        if (st > 0) {
          var top = proj(0, 0, Ht + STAR_UP), sx = top[0], sy = top[1];
          var streak = 0.25 * st;
          var lw = phone ? 90 : 160;
          var lg = g.createLinearGradient(sx - lw / 2, 0, sx + lw / 2, 0);
          lg.addColorStop(0, 'rgba(242,200,121,0)'); lg.addColorStop(0.5, 'rgba(255,246,230,' + streak.toFixed(3) + ')'); lg.addColorStop(1, 'rgba(242,200,121,0)');
          g.fillStyle = lg; g.fillRect(sx - lw / 2, sy - 1.5, lw, 3);
          var breathe = calm ? 1 : 1 + 0.08 * Math.sin(TAU * t / 2.4), rot = calm ? 0 : TAU * t / 60;
          var L = (phone ? 28 : 46) * st * breathe, Sh = (phone ? 14 : 24) * st * breathe;
          g.save(); g.translate(sx, sy); g.rotate(rot);
          for (k = 0; k < 8; k++) {
            var len = k % 2 ? Sh : L, wid = k % 2 ? 3 : 4;
            g.save(); g.rotate(k * Math.PI / 4); g.drawImage(RAY, -wid / 2, -len, wid, len); g.restore();
          }
          g.restore();
          var cr = (phone ? 7 : 10) * st * 1.6;
          g.drawImage(CORE, sx - cr, sy - cr, cr * 2, cr * 2);
          // Funken: steigen 20 px/s, verblassen über 3 s
          if (!calm && level === 0) {
            for (k = 0; k < sparks.length; k++) {
              var f = sparks[k];
              f.age += 0.016;
              if (f.age >= 3 || f.age < 0) { if (f.age >= 3) f.age = 0; f.x = sx + (Math.random() - 0.5) * 16; f.y = sy; f.vx = (Math.random() - 0.5) * 8; if (f.age < 0) continue; }
              var fy = f.y - f.age * 20, fxp = f.x + f.vx * f.age;
              g.globalAlpha = (1 - f.age / 3) * 0.9;
              g.drawImage(DOT, fxp - f.s * 1.5, fy - f.s * 1.5, f.s * 3, f.s * 3);
            }
            g.globalAlpha = 1;
          }
        }
      };
      return scene;
    }
  };
})();
