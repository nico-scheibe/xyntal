// Xyntal-Karte: Effekte (design.effect, Stärke design.fx, Bewegung aus design.still). Gilt für jede .my-card auf der
// Seite – Builder-Vorschau, öffentliche Karte und Mitglieder-Kacheln. Aussehen: card-fx.css.
//   data-effect = none|tilt|network|aurora|holo|edge, data-fx = soft|strong, data-still = "true"
//   Altdaten ohne data-effect: data-fx soft/strong ⇒ Neigung, sonst kein Effekt.
// Neigung (auch in Holo) nur mit Maus oder Stift: Auf Touch bleibt die Karte ruhig.
// Weniger Bewegung (prefers-reduced-motion) oder data-still: Standbild, keine Neigung.
// Neue oder geänderte Karten erkennt ein MutationObserver; sonst window.XyntalCardFx.refresh(card).
// window.XyntalCardFx.paint(...) zeichnet das Standbild eines Effekts für Bild-/Story-Export.
(() => {
  const EFFECTS = ["none", "tilt", "network", "aurora", "holo", "edge"];
  const TILT = { soft: 7, strong: 13 }; // Grad an der Kante
  const CREAM = "#EDE8DD";
  const EDGE_STILL = 296; // Lichtkante im Standbild: Abschnitt über der Ecke oben links (wie --cfx-a in card-fx.css)
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");
  const hasProp = !!(window.CSS && CSS.registerProperty);
  if (!hasProp) document.documentElement.classList.add("cfx-noprop");

  // ---------- Farben ----------
  const probe = document.createElement("canvas").getContext("2d");
  const rgbCache = new Map();
  function rgb(color, fallback = [237, 232, 221]) {
    const key = String(color || "").trim();
    if (!key) return fallback;
    if (rgbCache.has(key)) return rgbCache.get(key);
    let out = fallback;
    if (probe) {
      probe.fillStyle = "#010203"; probe.fillStyle = key; // ungültig ⇒ bleibt #010203
      const v = probe.fillStyle;
      let m;
      if (v !== "#010203" || /^#010203$/i.test(key)) {
        if ((m = /^#([0-9a-f]{6})$/i.exec(v))) out = [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16));
        else if ((m = /^rgba?\(([^)]+)\)$/.exec(v))) out = m[1].split(",").slice(0, 3).map((n) => Math.round(parseFloat(n)) || 0);
      }
    }
    rgbCache.set(key, out);
    return out;
  }
  const rgbaStr = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
  const COLOR_RE = /#[0-9a-f]{3,8}\b|rgba?\([^)]*\)|hsla?\([^)]*\)/gi;
  const lastColor = (grad) => { const m = String(grad || "").match(COLOR_RE); return m ? m[m.length - 1] : ""; };

  // Zufall mit festem Startwert: dasselbe Standbild bei jedem Aufruf
  function rng(seed) {
    let a = seed >>> 0 || 1;
    return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };

  // ---------- Netzwerk: Punkte und Zeichnen (live und Export) ----------
  const NET = { soft: { n: 14, v: 3 }, strong: { n: 22, v: 6 } };
  const LINK = 70;
  function makePoints(seed, level, w, h) {
    const r = rng(seed), cfg = NET[level] || NET.soft, pts = [];
    for (let i = 0; i < cfg.n; i++) {
      const a = r() * Math.PI * 2;
      pts.push({ x: r() * w, y: r() * h * 0.8, vx: Math.cos(a) * cfg.v, vy: Math.sin(a) * cfg.v, r: 1.2 + r() * 0.6, accent: i < 3 });
    }
    return pts;
  }
  function stepPoints(pts, w, h, dt) {
    const maxY = h * 0.8; // unterste 20 % frei (Avatar)
    for (const p of pts) {
      p.x += p.vx * dt; p.y += p.vy * dt;
      if (p.x < 0) { p.x = -p.x; p.vx = Math.abs(p.vx); } else if (p.x > w) { p.x = 2 * w - p.x; p.vx = -Math.abs(p.vx); }
      if (p.y < 0) { p.y = -p.y; p.vy = Math.abs(p.vy); } else if (p.y > maxY) { p.y = 2 * maxY - p.y; p.vy = -Math.abs(p.vy); }
    }
  }
  function glow(k, x, y, radius, c, a) {
    const g = k.createRadialGradient(x, y, 0, x, y, radius);
    g.addColorStop(0, rgbaStr(c, a)); g.addColorStop(1, rgbaStr(c, 0));
    k.fillStyle = g; k.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  }
  // k ist auf CSS-Pixel des Titelbilds skaliert; m = Deckkraft-Faktor (helle Karte im Export 0,6)
  function drawNet(k, pts, t1, m = 1, pulse = null) {
    const cream = rgb(CREAM), c1 = rgb(t1);
    k.lineWidth = 1;
    for (let i = 0; i < pts.length; i++) {
      for (let j = i + 1; j < pts.length; j++) {
        const d = Math.hypot(pts[i].x - pts[j].x, pts[i].y - pts[j].y);
        if (d >= LINK) continue;
        k.strokeStyle = rgbaStr(cream, 0.18 * (1 - d / LINK) * m);
        k.beginPath(); k.moveTo(pts[i].x, pts[i].y); k.lineTo(pts[j].x, pts[j].y); k.stroke();
      }
    }
    for (const p of pts) {
      if (p.accent) glow(k, p.x, p.y, 6, c1, 0.55 * m);
      k.fillStyle = p.accent ? rgbaStr(c1, m) : rgbaStr(cream, 0.55 * m);
      k.beginPath(); k.arc(p.x, p.y, p.r, 0, Math.PI * 2); k.fill();
    }
    if (pulse) {
      glow(k, pulse.x, pulse.y, 7, c1, 0.8 * m);
      k.fillStyle = rgbaStr(c1, m); k.beginPath(); k.arc(pulse.x, pulse.y, 1.6, 0, Math.PI * 2); k.fill();
    }
  }

  // ---------- Zustand je Karte ----------
  const states = new WeakMap(); // card → { effect, level, still, cover, net, ... }
  const live = new Set();       // Karten mit Netzwerk-Canvas oder Holo (für den gemeinsamen Loop)
  const io = "IntersectionObserver" in window ? new IntersectionObserver((entries) => {
    for (const e of entries) {
      const st = states.get(e.target); if (!st) continue;
      st.visible = e.isIntersecting;
      e.target.classList.toggle("cfx-run", e.isIntersecting);
      if (st.net && !e.isIntersecting && st.still) drawStill(st);
    }
    kick();
  }, { rootMargin: "80px" }) : null;
  const ro = "ResizeObserver" in window ? new ResizeObserver((entries) => {
    for (const e of entries) {
      const card = e.target.closest(".my-card"), st = card && states.get(card);
      if (st && st.net) sizeNet(st);
    }
  }) : null;

  function resolve(card) {
    const ds = card.dataset;
    const level = ds.fx === "strong" ? "strong" : "soft";
    let effect;
    if (ds.effect !== undefined) effect = EFFECTS.includes(ds.effect) ? ds.effect : "none";
    else effect = ds.fx === "soft" || ds.fx === "strong" ? "tilt" : "none";
    return { effect, level, still: ds.still === "true" };
  }
  const isStill = (st) => st.still || reduce.matches;

  function colors(card, st) {
    const inline = card.style.getPropertyValue("--tg") + "|" + card.style.getPropertyValue("--t1");
    if (st.colorKey === inline && st.t1) return false;
    st.colorKey = inline;
    const cs = getComputedStyle(card);
    st.t1 = cs.getPropertyValue("--t1").trim() || "#B95CFF";
    const c2 = lastColor(card.style.getPropertyValue("--tg") || cs.getPropertyValue("--tg")) || st.t1;
    if (card.style.getPropertyValue("--cfx-c2") !== c2) card.style.setProperty("--cfx-c2", c2);
    return true;
  }

  function layer(parent, kind, make) {
    let el = parent.querySelector(":scope > .cfx-fx");
    if (el && el.dataset.cfxKind === kind) return el;
    if (el) el.remove();
    if (!kind) return null;
    el = make();
    el.classList.add("cfx-fx");
    el.dataset.cfxKind = kind;
    el.setAttribute("aria-hidden", "true");
    parent.prepend(el);
    return el;
  }
  const span = (cls, inner = "") => () => { const s = document.createElement("span"); s.className = cls; s.innerHTML = inner; return s; };

  function teardown(card) {
    const st = states.get(card); if (!st) return;
    if (io) io.unobserve(card);
    if (ro && st.cover) ro.unobserve(st.cover);
    live.delete(card);
    states.delete(card);
  }

  function refresh(card) {
    if (!card || !card.classList || !card.classList.contains("my-card")) return;
    const r = resolve(card);
    let st = states.get(card);
    if (r.effect === "none" && !st && !card.dataset.cfx) return; // nichts zu tun, nichts anlegen
    if (!st) { st = { visible: !io }; states.set(card, st); }
    if (card.dataset.cfx !== r.effect) card.dataset.cfx = r.effect;
    if (card.dataset.cfxLv !== r.level) card.dataset.cfxLv = r.level;
    const levelChanged = st.level !== r.level;
    Object.assign(st, r);
    colors(card, st);

    // Ebenen auf der Karte (Holo, Lichtkante) und im Titelbild (Nordlicht, Netzwerk)
    const cardKind = r.effect === "holo" || r.effect === "edge" ? r.effect : "";
    layer(card, cardKind, r.effect === "edge" ? span("cfx-edge", "<b><i></i></b><i></i>") : span("cfx-holo"));
    if (r.effect === "edge") {
      // Radius der Innenkante (Karte schneidet am Innenrand ab)
      const cs = getComputedStyle(card);
      const rad = Math.max(0, (parseFloat(cs.borderTopLeftRadius) || 0) - (parseFloat(cs.borderTopWidth) || 0));
      if (card.style.getPropertyValue("--cfx-r") !== `${rad}px`) card.style.setProperty("--cfx-r", `${rad}px`);
    }
    const cover = card.querySelector(".mc-cover");
    if (st.cover && st.cover !== cover && ro) ro.unobserve(st.cover);
    const coverKind = r.effect === "aurora" || r.effect === "network" ? r.effect : "";
    if (cover) layer(cover, coverKind, r.effect === "aurora" ? span("cfx-aurora", "<i></i><i></i><i></i>") : () => document.createElement("canvas"));
    if (cover !== st.cover && cover && ro) ro.observe(cover);
    st.cover = cover;

    if (r.effect === "network" && cover) {
      const canvas = cover.querySelector(":scope > canvas.cfx-fx");
      canvas.classList.add("cfx-net");
      if (!st.net || st.net.canvas !== canvas) st.net = { canvas, ctx: canvas.getContext("2d"), w: 0, h: 0, pts: null, next: 3, pulse: null, time: 0 };
      if (levelChanged) st.net.pts = null;
      sizeNet(st);
    } else st.net = null;

    if (r.effect === "holo" && !st.still) watchOrientation();
    if (r.effect === "network" || r.effect === "holo") live.add(card); else live.delete(card);
    if (r.effect === "none" || r.effect === "tilt") { if (io) io.unobserve(card); card.classList.remove("cfx-run"); }
    else if (io) io.observe(card); else card.classList.add("cfx-run");
    if (st.net && isStill(st)) drawStill(st);
    kick();
  }

  function sizeNet(st) {
    const net = st.net; if (!net || !st.cover) return;
    const w = st.cover.clientWidth, h = st.cover.clientHeight;
    if (!w || !h) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    if (net.w && net.pts && (net.w !== w || net.h !== h)) for (const p of net.pts) { p.x *= w / net.w; p.y *= h / net.h; }
    if (net.w !== w || net.h !== h || net.dpr !== dpr) {
      net.w = w; net.h = h; net.dpr = dpr;
      net.canvas.width = Math.round(w * dpr); net.canvas.height = Math.round(h * dpr);
    }
    if (!net.pts) {
      const name = (st.cover.closest(".my-card")?.querySelector(".mc-name")?.textContent || "").trim();
      net.pts = makePoints(hash(name || "xyntal"), st.level, w, h);
    }
    drawNetFrame(st);
  }
  function drawNetFrame(st) {
    const net = st.net; if (!net || !net.w) return;
    const k = net.ctx;
    k.setTransform(net.dpr, 0, 0, net.dpr, 0, 0);
    k.clearRect(0, 0, net.w, net.h);
    drawNet(k, net.pts, st.t1, 1, isStill(st) ? null : net.pulse);
  }
  function drawStill(st) { if (st.net) { st.net.pulse = null; drawNetFrame(st); } }

  // ---------- Holo: Lagesensor (nur ohne Erlaubnis-Abfrage – nie requestPermission aufrufen) ----------
  const ori = { on: false, target: 35, cur: 35, active: false };
  function watchOrientation() {
    if (ori.on) return;
    ori.on = true;
    const D = window.DeviceOrientationEvent;
    if (!D || typeof D.requestPermission === "function") return; // iOS: Erlaubnis nötig ⇒ Band wandert selbst
    addEventListener("deviceorientation", (e) => {
      if (typeof e.gamma !== "number" || !isFinite(e.gamma)) return; // Desktop meldet null
      ori.target = Math.min(100, Math.max(0, ((e.gamma + 20) / 40) * 100)); // ±20° ≈ ganze Karte
      ori.active = true;
      kick();
    }, { passive: true });
  }

  // ---------- Ein gemeinsamer Loop: Netzwerk-Canvas + geglätteter Lagesensor ----------
  let raf = 0, lastT = 0;
  function kick() { if (!raf && !document.hidden) { lastT = 0; raf = requestAnimationFrame(loop); } }
  function loop(t) {
    raf = 0;
    if (document.hidden) return;
    const dt = lastT ? Math.min(0.05, (t - lastT) / 1000) : 0;
    lastT = t;
    let more = false;
    let oriMoved = false;
    if (ori.active) {
      const d = ori.target - ori.cur;
      ori.cur += d * (dt ? 1 - Math.exp(-(dt * 1000) / 150) : 0);
      if (Math.abs(d) > 0.1) { more = true; oriMoved = true; } else if (dt) ori.cur = ori.target;
    }
    for (const card of live) {
      const st = states.get(card);
      if (!st || !card.isConnected) { teardown(card); continue; }
      if (!st.visible || isStill(st)) continue;
      if (st.effect === "holo" && ori.active) {
        if (!card.classList.contains("cfx-ori")) card.classList.add("cfx-ori");
        if (oriMoved || !st.oriSet) { card.style.setProperty("--cfx-ori", `${ori.cur.toFixed(1)}%`); st.oriSet = true; }
      }
      const net = st.net;
      if (net && net.pts && net.w) {
        more = true;
        if (dt) {
          stepPoints(net.pts, net.w, net.h, dt);
          if (st.level === "strong") {
            net.time += dt;
            if (net.pulse) {
              const p = Math.min(1, (net.time - net.pulse.t0) / 0.8), a = net.pts[net.pulse.a], b = net.pts[net.pulse.b];
              net.pulse.x = a.x + (b.x - a.x) * p; net.pulse.y = a.y + (b.y - a.y) * p;
              if (p >= 1) net.pulse = null;
            }
            if (net.time >= net.next) {
              net.next = net.time + 3;
              const i = Math.floor(Math.random() * net.pts.length), A = net.pts[i];
              let best = -1, bd = LINK;
              net.pts.forEach((B, j) => { const d = Math.hypot(A.x - B.x, A.y - B.y); if (j !== i && d < bd) { bd = d; best = j; } });
              if (best >= 0) net.pulse = { a: i, b: best, t0: net.time, x: A.x, y: A.y };
            }
          }
        }
        drawNetFrame(st);
      }
    }
    if (more) raf = requestAnimationFrame(loop);
  }
  document.addEventListener("visibilitychange", () => { if (!document.hidden) kick(); });

  // ---------- Neigung + Holo-Band folgen Maus/Stift ----------
  const TILT_SEL = '.my-card[data-cfx="tilt"], .my-card[data-cfx="holo"]';
  let card = null, rect = null, last = null, praf = 0;
  function release() {
    if (!card) return;
    card.classList.remove("fx-on");
    card.style.removeProperty("--fx-rot");
    card = null; rect = null; last = null;
  }
  function apply() {
    praf = 0;
    if (!card || !last) return;
    const st = states.get(card) || resolve(card);
    const max = TILT[st.level];
    // Bewegung aus (Besitzer): nichts folgt der Maus, auch der Lichtschein nicht. Reduzierte Bewegung (Betrachter)
    // bleibt wie bisher: Schein darf folgen, nur keine Neigung.
    if (!card.isConnected || st.still || (st.effect !== "tilt" && st.effect !== "holo")) { release(); return; }
    const x = Math.min(1, Math.max(0, (last.x - rect.left) / rect.width));
    const y = Math.min(1, Math.max(0, (last.y - rect.top) / rect.height));
    card.style.setProperty("--fx-x", `${(x * 100).toFixed(1)}%`);
    card.style.setProperty("--fx-y", `${(y * 100).toFixed(1)}%`);
    card.style.setProperty("--fx-sx", `${((x * 0.7 + y * 0.3) * 100).toFixed(1)}%`);
    if (reduce.matches) { card.style.removeProperty("--fx-rot"); return; }
    // Die Stelle unter dem Zeiger gibt etwas nach: oben → rotateX+, links → rotateY−
    const rx = (0.5 - y) * max, ry = (x - 0.5) * max;
    const angle = Math.hypot(rx, ry);
    if (angle < 0.05) card.style.removeProperty("--fx-rot");
    else card.style.setProperty("--fx-rot", `${rx.toFixed(3)} ${ry.toFixed(3)} 0 ${angle.toFixed(2)}deg`);
  }
  document.addEventListener("pointermove", (e) => {
    if (e.pointerType !== "mouse" && e.pointerType !== "pen") return;
    if (card && rect) {
      // Geht der Zeiger aus der (beim Betreten gemessenen) Fläche, ist Schluss – kein Flackern an der Kante
      const out = e.clientX < rect.left - 2 || e.clientX > rect.right + 2 || e.clientY < rect.top - 2 || e.clientY > rect.bottom + 2;
      if (out) release();
    }
    if (!card) {
      const hit = e.target.closest?.(TILT_SEL);
      if (!hit || hit.dataset.still === "true") return;
      card = hit; rect = hit.getBoundingClientRect();
      card.classList.add("fx-on");
    }
    last = { x: e.clientX, y: e.clientY };
    if (!praf) praf = requestAnimationFrame(apply);
  }, { passive: true });
  document.addEventListener("pointerout", (e) => { if (!e.relatedTarget) release(); }, { passive: true });
  addEventListener("scroll", release, { passive: true, capture: true });
  addEventListener("blur", release);

  // ---------- Karten finden: beim Start und bei jeder Änderung ----------
  const ATTRS = ["data-effect", "data-fx", "data-still", "data-surface"];
  function scan(root) {
    if (!root || root.nodeType !== 1) return;
    if (root.classList.contains("my-card")) refresh(root);
    root.querySelectorAll(".my-card").forEach(refresh);
  }
  const mo = new MutationObserver((list) => {
    const todo = new Set();
    for (const m of list) {
      if (m.type === "attributes") {
        const t = m.target;
        if (!t.classList || !t.classList.contains("my-card")) continue;
        if (m.attributeName === "style") { const st = states.get(t); if (st && colors(t, st) && st.net) drawNetFrame(st); }
        else todo.add(t);
        continue;
      }
      m.removedNodes.forEach((n) => {
        if (n.nodeType !== 1 || n.isConnected) return;
        if (n.classList.contains("my-card")) teardown(n);
        n.querySelectorAll?.(".my-card").forEach(teardown);
      });
      m.addedNodes.forEach((n) => {
        if (n.nodeType !== 1 || n.classList.contains("cfx-fx")) return;
        if (n.classList.contains("my-card")) todo.add(n);
        n.querySelectorAll?.(".my-card").forEach((c) => todo.add(c));
      });
      // Wurde in einer Karte etwas ersetzt (z. B. das Titelbild), Ebenen prüfen – refresh ist idempotent
      const host = m.target.closest?.(".my-card");
      if (host && states.has(host)) todo.add(host);
    }
    todo.forEach((c) => { if (c.isConnected) refresh(c); });
  });
  mo.observe(document.documentElement, { subtree: true, childList: true, attributes: true, attributeFilter: ATTRS.concat("style") });
  const start = () => scan(document.body);
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start, { once: true }); else start();
  reduce.addEventListener?.("change", () => document.querySelectorAll(".my-card[data-cfx]").forEach(refresh));

  // ---------- Export: Standbild eines Effekts auf einen Canvas der ganzen Karte ----------
  function roundRect(k, x, y, w, h, r) {
    r = Math.max(0, Math.min(r, w / 2, h / 2));
    k.beginPath();
    k.moveTo(x + r, y); k.lineTo(x + w - r, y); k.arc(x + w - r, y + r, r, -Math.PI / 2, 0);
    k.lineTo(x + w, y + h - r); k.arc(x + w - r, y + h - r, r, 0, Math.PI / 2);
    k.lineTo(x + r, y + h); k.arc(x + r, y + h - r, r, Math.PI / 2, Math.PI);
    k.lineTo(x, y + r); k.arc(x + r, y + r, r, Math.PI, Math.PI * 1.5);
    k.closePath();
  }
  // Punkte entlang des abgerundeten Rechtecks (für die Lichtkante: Farbe je Winkel wie conic-gradient)
  function perimeter(x, y, w, h, r, step) {
    const out = [];
    const seg = (x0, y0, x1, y1) => { const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / step)); for (let i = 0; i < n; i++) out.push([x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n]); };
    const arc = (cx, cy, a0) => { const n = Math.max(2, Math.ceil((r * Math.PI / 2) / step)); for (let i = 0; i < n; i++) { const a = a0 + (Math.PI / 2) * i / n; out.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); } };
    seg(x + r, y, x + w - r, y); arc(x + w - r, y + r, -Math.PI / 2);
    seg(x + w, y + r, x + w, y + h - r); arc(x + w - r, y + h - r, 0);
    seg(x + w - r, y + h, x + r, y + h); arc(x + r, y + h - r, Math.PI / 2);
    seg(x, y + h - r, x, y + r); arc(x + r, y + r, Math.PI);
    return out;
  }
  // Farbe der Lichtkante bei CSS-Winkel deg (0° = oben, im Uhrzeigersinn) – wie --cfx-seg in card-fx.css
  function edgeColor(deg, from, strong, stops) {
    let a = (((deg - from) % 360) + 360) % 360;
    if (strong && a >= 180) a -= 180;
    if (a >= 64.8) return null;
    const pos = [0, 13, 29, 36, 52, 64.8];
    let i = 0; while (i < pos.length - 2 && a > pos[i + 1]) i++;
    const f = (a - pos[i]) / (pos[i + 1] - pos[i]), A = stops[i], B = stops[i + 1];
    return [0, 1, 2, 3].map((n) => A[n] + (B[n] - A[n]) * f);
  }

  // ctx: Canvas der ganzen Karte (W × H), coverH: Höhe des Titelbilds, colors: Kartenfarben (wie XyntalBanners.paint),
  // radius: Eckradius. opts (optional): { surface: "light" } für die helle Karte, { image: true } bei eigenem Bild/Video (Nordlicht ×0,7). Neigung/Keiner zeichnen nichts.
  function paint(ctx, effect, level, W, H, coverH, colors, radius, opts = {}) {
    if (!ctx || !EFFECTS.includes(effect) || effect === "none" || effect === "tilt") return;
    const strong = level === "strong";
    const C = Array.isArray(colors) && colors.length ? colors : ["#B95CFF"];
    const t1 = rgb(C[0]), c2 = rgb(C[C.length - 1], t1), cream = rgb(CREAM);
    const light = opts && opts.surface === "light", m = light ? 0.6 : 1;
    const sc = W / 380;
    const r = Math.max(0, Number(radius) || 0);
    ctx.save();
    roundRect(ctx, 0, 0, W, H, r); ctx.clip();
    ctx.globalCompositeOperation = light ? "source-over" : "screen";

    if (effect === "network") {
      const w = W / sc, h = coverH / sc;
      ctx.beginPath(); ctx.rect(0, 0, W, coverH); ctx.clip();
      ctx.scale(sc, sc);
      drawNet(ctx, makePoints(hash("xyntal"), strong ? "strong" : "soft", w, h), rgbaStr(t1, 1), m);
    } else if (effect === "aurora") {
      // Nordlicht in Mittelstellung, nach oben transparent, 24 px Auslauf in den Kartenkörper
      const ext = 24 * sc, AH = coverH + ext;
      const off = document.createElement("canvas"); off.width = Math.max(1, Math.round(W)); off.height = Math.max(1, Math.round(AH));
      const k = off.getContext("2d");
      const bands = [[-0.25, 0.38, 0.95, 0.80, -8, t1], [0.30, 0.26, 1.00, 0.78, 7, c2], [0, 0.56, 1.20, 0.64, -3, t1]];
      k.globalCompositeOperation = "screen";
      for (const [lx, ty, bw, bh, rot, col] of bands) {
        const cx = (lx + bw / 2) * W, cy = (ty + bh / 2) * AH, rx = bw * W / 2, ry = bh * AH / 2;
        k.save(); k.translate(cx, cy); k.rotate(rot * Math.PI / 180); k.scale(rx, ry);
        const g = k.createRadialGradient(0, 0, 0, 0, 0, 1);
        g.addColorStop(0, rgbaStr(col, 1)); g.addColorStop(0.55, rgbaStr(col, 0.45)); g.addColorStop(1, rgbaStr(col, 0));
        k.fillStyle = g; k.beginPath(); k.arc(0, 0, 1, 0, Math.PI * 2); k.fill(); k.restore();
      }
      k.globalCompositeOperation = "destination-in";
      const mk = k.createLinearGradient(0, 0, 0, AH);
      mk.addColorStop(0, "rgba(0,0,0,0)"); mk.addColorStop(0.22, "rgba(0,0,0,.35)"); mk.addColorStop(0.62, "#000");
      mk.addColorStop(Math.max(0.62, 1 - ext / AH), "#000"); mk.addColorStop(1, "rgba(0,0,0,0)");
      k.fillStyle = mk; k.fillRect(0, 0, W, AH);
      ctx.globalAlpha = (strong ? 0.55 : 0.35) * m * (opts && opts.image ? 0.7 : 1);
      ctx.drawImage(off, 0, 0, W, AH);
    } else if (effect === "holo") {
      // Glanzband 115° bei 35 % (wie linear-gradient in CSS)
      const a = 115 * Math.PI / 180, dx = Math.sin(a), dy = -Math.cos(a);
      const L = Math.abs(W * dx) + Math.abs(H * dy);
      const x0 = W / 2 - dx * L / 2, y0 = H / 2 - dy * L / 2, x1 = W / 2 + dx * L / 2, y1 = H / 2 + dy * L / 2;
      const g = ctx.createLinearGradient(x0, y0, x1, y1), hp = 0.35;
      const st = [[-0.20, t1, 0], [-0.12, t1, 1], [-0.02, cream, 1], [0.08, c2, 1], [0.14, t1, 1], [0.20, t1, 0]];
      for (const [o, col, al] of st) g.addColorStop(Math.min(1, Math.max(0, hp + o)), rgbaStr(col, al));
      ctx.globalAlpha = (strong ? 0.22 : 0.10) * m;
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      if (strong) {
        // feine Linien parallel zum Band, alle 3 px
        ctx.globalAlpha = 0.04 * m; ctx.strokeStyle = CREAM; ctx.lineWidth = sc;
        const px = -dy, py = dx, ext = Math.hypot(W, H);
        for (let s = -L / 2; s <= L / 2; s += 3 * sc) {
          const cx = W / 2 + dx * s, cy = H / 2 + dy * s;
          ctx.beginPath(); ctx.moveTo(cx - px * ext, cy - py * ext); ctx.lineTo(cx + px * ext, cy + py * ext); ctx.stroke();
        }
      }
    } else if (effect === "edge") {
      // Lichtkante im Standbild: Abschnitt oben links, wie in card-fx.css – fester Rand auf ~35 %, Linie innen am Rand,
      // Kern voll deckend (dunkel Cremeweiß, hell --t1), Innenschein nur am Abschnitt.
      const bw = 1.5 * sc, lw = (strong ? 2.5 : 2) * sc;
      const glowW = (strong ? 16 : 10) * sc, glowA = strong ? 0.65 : 0.45;
      const bg = light ? [255, 255, 255] : [26, 26, 35];
      ctx.globalCompositeOperation = "source-over";
      roundRect(ctx, bw / 2, bw / 2, W - bw, H - bw, Math.max(0, r - bw / 2));
      ctx.strokeStyle = rgbaStr(bg, 0.65); ctx.lineWidth = bw; ctx.stroke();
      ctx.globalCompositeOperation = light ? "source-over" : "screen";
      const core = light ? t1 : cream, s1 = light ? c2 : t1;
      const stops = [[...s1, 0], [...s1, 1], [...core, 1], [...core, 1], [...c2, 1], [...c2, 0]];
      const ins = bw + lw / 2;
      const pts = perimeter(ins, ins, W - 2 * ins, H - 2 * ins, Math.max(0, r - ins), Math.max(1, 1.5 * sc));
      const pass = (k, width, alpha) => {
        k.lineCap = "butt"; k.lineWidth = width;
        for (let i = 0; i < pts.length; i++) {
          const p = pts[i], q = pts[(i + 1) % pts.length];
          const deg = (Math.atan2((p[0] + q[0]) / 2 - W / 2, -((p[1] + q[1]) / 2 - H / 2)) * 180) / Math.PI;
          const c = edgeColor(deg, EDGE_STILL, strong, stops);
          if (!c || c[3] <= 0.01) continue;
          k.strokeStyle = rgbaStr(c, c[3] * alpha);
          k.beginPath(); k.moveTo(p[0], p[1]); k.lineTo(q[0], q[1]); k.stroke();
        }
      };
      // Innenschein: breiter Strich, klein gerechnet und wieder groß gezogen (weich, ohne ctx.filter), auf die Karte begrenzt
      const f = Math.max(2, Math.round(glowW / 3));
      const sw = Math.max(1, Math.ceil(W / f)), sh = Math.max(1, Math.ceil(H / f));
      const g1 = document.createElement("canvas"); g1.width = sw; g1.height = sh;
      const gk = g1.getContext("2d"); gk.scale(1 / f, 1 / f); pass(gk, glowW, 1);
      const g2 = document.createElement("canvas"); g2.width = Math.max(1, sw >> 1); g2.height = Math.max(1, sh >> 1);
      const g2k = g2.getContext("2d"); g2k.imageSmoothingQuality = "high"; g2k.drawImage(g1, 0, 0, g2.width, g2.height);
      ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = "high";
      ctx.globalAlpha = glowA; ctx.drawImage(g2, 0, 0, W, H);
      ctx.globalAlpha = 1;
      pass(ctx, lw, 1);
    }
    ctx.restore();
  }

  window.XyntalCardFx = { refresh, paint, EFFECTS: EFFECTS.slice() };
})();
