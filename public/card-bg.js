// Xyntal-Karte: Hintergrund der ganzen Karte (design.bg). Gilt für jede .my-card mit data-bg auf der Seite –
// Builder-Vorschau, öffentliche Karte, Mitglieder-Kacheln, Vorlagen-Galerie. Aussehen: card-bg.css.
//   data-bg = none|grain|dusk|stardust|gridlight|veil|ripple|prism|mythos
// Die Liste und die Stufen stehen in der Datenbank (card_backgrounds() in 20261218120000_karten_vorlagen.sql);
// hier nur, was gezeichnet wird. Freischaltung prüft der Server beim Speichern – gezeigt wird, was gespeichert ist.
// Bewegung aus (data-still="true") oder prefers-reduced-motion: Standbild. Außerhalb des Bildschirms pausiert (.cbg-run).
// window.XyntalCardBg.paint(...) zeichnet das Standbild für Bild-/Story-Export.
(() => {
  const LIST = [
    { id: "none", label: "Keiner", tier: "free" },
    { id: "grain", label: "Körnung", tier: "free" },
    { id: "dusk", label: "Dämmerung", tier: "free", animated: true },
    { id: "stardust", label: "Sternenstaub", tier: "paid", animated: true },
    { id: "gridlight", label: "Gitterlicht", tier: "paid", animated: true },
    { id: "veil", label: "Schleier", tier: "paid", animated: true },
    { id: "ripple", label: "Wellenlinien", tier: "paid", animated: true },
    { id: "prism", label: "Prisma", tier: "trust4", animated: true },
    { id: "mythos", label: "Mythos", tier: "mythic", animated: true },
  ];
  const IDS = LIST.map((b) => b.id);
  const valid = (id) => (IDS.includes(id) ? id : "none");
  // Aufbau je Hintergrund: Anzahl der Ebenen (<i>), Rest macht CSS
  const LAYERS = { grain: 1, dusk: 2, stardust: 2, gridlight: 2, veil: 3, ripple: 2, prism: 2, mythos: 3 };

  const lastHex = (s) => { const m = String(s || "").match(/#[0-9a-f]{6}/gi); return m ? m[m.length - 1] : ""; };

  const io = "IntersectionObserver" in window ? new IntersectionObserver((entries) => {
    for (const e of entries) e.target.classList.toggle("cbg-run", e.isIntersecting);
  }, { rootMargin: "80px" }) : null;

  function refresh(card) {
    if (!card || !card.classList || !card.classList.contains("my-card")) return;
    const id = valid(card.dataset.bg);
    let el = card.querySelector(":scope > .cbg");
    if (id === "none") {
      if (el) el.remove();
      if (io) io.unobserve(card);
      card.classList.remove("cbg-run");
      return;
    }
    if (!el || el.dataset.kind !== id) {
      if (el) el.remove();
      el = document.createElement("span");
      el.className = "cbg";
      el.dataset.kind = id;
      el.setAttribute("aria-hidden", "true");
      el.innerHTML = "<i></i>".repeat(LAYERS[id] || 1);
      card.prepend(el);
    }
    // Zweite Farbe der Karte (Ende des Verlaufs); --t1 setzt die Karte selbst
    const c2 = lastHex(card.style.getPropertyValue("--tg")) || lastHex(getComputedStyle(card).getPropertyValue("--tg"));
    if (c2 && card.style.getPropertyValue("--cbg-c2") !== c2) card.style.setProperty("--cbg-c2", c2);
    if (io) io.observe(card); else card.classList.add("cbg-run");
  }

  function scan(root) {
    if (!root || !root.querySelectorAll) return;
    if (root.classList && root.classList.contains("my-card")) refresh(root);
    root.querySelectorAll(".my-card").forEach(refresh);
  }
  const mo = new MutationObserver((list) => {
    for (const m of list) {
      if (m.type === "attributes") refresh(m.target);
      else m.addedNodes.forEach((n) => { if (n.nodeType === 1) scan(n); });
    }
  });
  function start() {
    scan(document.body);
    mo.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ["data-bg", "style"] });
  }
  if (document.body) start(); else document.addEventListener("DOMContentLoaded", start);

  // ---------- Standbild für den Export ----------
  const probe = document.createElement("canvas").getContext("2d");
  function rgb(color) {
    if (!probe) return [237, 232, 221];
    probe.fillStyle = "#EDE8DD"; probe.fillStyle = color || "#EDE8DD";
    const v = probe.fillStyle;
    if (v[0] === "#") return [1, 3, 5].map((i) => parseInt(v.slice(i, i + 2), 16));
    const m = v.match(/\d+(\.\d+)?/g);
    return m ? m.slice(0, 3).map(Number) : [237, 232, 221];
  }
  const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
  // Feste Pseudo-Zufallsfolge, damit das Bild jedes Mal gleich aussieht
  function rand(seed) { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

  // ctx: Zielfläche (schon auf die Karte beschnitten oder nicht), W/H: Größe der Karte, colors: Farben der Karte,
  // opts.surface: "light"|"dark". Zeichnet nur den Hintergrund, Inhalt kommt danach.
  function paint(ctx, id, W, H, colors, opts = {}) {
    id = valid(id);
    if (!ctx || id === "none") return;
    const C = Array.isArray(colors) && colors.length ? colors : ["#B95CFF"];
    const t1 = rgb(C[0]), c2 = rgb(C[C.length - 1]), cream = [237, 232, 221], gold = [232, 196, 106];
    const light = opts.surface === "light", m = light ? 0.55 : 1;
    const sc = W / 380, r = rand(7);
    ctx.save();
    const blob = (x, y, rad, col, a) => {
      const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
      g.addColorStop(0, rgba(col, a)); g.addColorStop(1, rgba(col, 0));
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    };
    const dots = (n, col, maxR, a, yFrom = 0) => {
      for (let i = 0; i < n; i++) {
        ctx.fillStyle = rgba(col, a * (0.4 + r() * 0.6));
        ctx.beginPath(); ctx.arc(r() * W, yFrom + r() * (H - yFrom), (0.6 + r() * maxR) * sc, 0, Math.PI * 2); ctx.fill();
      }
    };
    if (id === "grain") {
      const step = Math.max(2, Math.round(2 * sc));
      for (let y = 0; y < H; y += step) for (let x = 0; x < W; x += step) {
        const v = r();
        if (v > 0.55) { ctx.fillStyle = light ? `rgba(0,0,0,${(v - 0.55) * 0.12})` : `rgba(255,255,255,${(v - 0.55) * 0.1})`; ctx.fillRect(x, y, step, step); }
      }
    } else if (id === "dusk") {
      blob(W * 0.15, H * 0.85, W * 0.9, t1, 0.22 * m);
      blob(W * 0.95, H * 0.35, W * 0.8, c2, 0.18 * m);
    } else if (id === "stardust") {
      blob(W * 0.5, H, W, t1, 0.12 * m);
      dots(Math.round(140 * sc), light ? t1 : cream, 1.1, 0.55 * m);
    } else if (id === "gridlight") {
      const g = 22 * sc;
      ctx.strokeStyle = rgba(light ? [0, 0, 0] : cream, light ? 0.06 : 0.05); ctx.lineWidth = Math.max(1, sc);
      for (let x = 0; x <= W; x += g) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
      for (let y = 0; y <= H; y += g) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
      blob(W * 0.3, H * 0.6, W * 0.55, t1, 0.16 * m);
    } else if (id === "veil") {
      blob(W * 0.1, H * 0.3, W * 0.8, t1, 0.2 * m);
      blob(W * 0.9, H * 0.6, W * 0.8, c2, 0.18 * m);
      blob(W * 0.5, H * 1.0, W * 0.7, cream, 0.06 * m);
    } else if (id === "ripple") {
      ctx.lineWidth = Math.max(1, sc);
      for (let k = 1; k < 22; k++) {
        ctx.strokeStyle = rgba(k % 2 ? t1 : c2, (0.16 - k * 0.006) * m);
        ctx.beginPath(); ctx.arc(0, H, k * 26 * sc, 0, Math.PI * 2); ctx.stroke();
      }
    } else if (id === "prism") {
      if (ctx.createConicGradient) {
        const g = ctx.createConicGradient(0, W * 0.5, H * 0.45);
        [t1, cream, c2, t1].forEach((c, i, a) => g.addColorStop(i / (a.length - 1), rgba(c, 0.16 * m)));
        ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      } else blob(W * 0.5, H * 0.45, W, t1, 0.16 * m);
      const band = ctx.createLinearGradient(0, 0, W, H);
      band.addColorStop(0.3, rgba(cream, 0)); band.addColorStop(0.42, rgba(cream, 0.1 * m)); band.addColorStop(0.54, rgba(cream, 0));
      ctx.fillStyle = band; ctx.fillRect(0, 0, W, H);
    } else if (id === "mythos") {
      blob(W * 0.5, H * 1.05, W * 0.9, gold, 0.2 * m);
      blob(W * 0.5, H * 0.2, W * 0.7, t1, 0.12 * m);
      dots(Math.round(60 * sc), gold, 1.6, 0.7 * m, H * 0.35);
    }
    ctx.restore();
  }

  window.XyntalCardBg = { LIST: LIST.map((b) => ({ ...b })), IDS: IDS.slice(), valid, refresh, paint };
})();
