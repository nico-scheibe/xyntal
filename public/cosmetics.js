// Xyntal Cosmetics – Rahmen-Engine (Design-Pakete, docs/cosmetics-spec.md Abschnitte 1–3, 5, 7).
// Katalog: /cosmetics.json (erzeugt von tools/cosmetics-insets.py). Aussehen: cosmetics.css.
// Alles liegt als eigene Ebene (aria-hidden, pointer-events:none) über/unter dem Inhalt,
// der Inhalt bleibt bedienbar. Code-Teile registriert cosmetics-code.js über register().
//
//   XyntalCosmetics.ready                  Promise, lädt den Katalog einmal
//   .get(id) / .list(type) / .packs() / .register(item) / .registerPack({id, name, items, price})
//   Vor dem Laden der Engine: window.XyntalCosmeticsQueue = [{kind:'item'|'pack', ...}] wird beim Start abgearbeitet.
//   .frame(el, id, area)   .deco(avatarEl, id)   .effect(cardEl, id, {static})
//   .plate(el, id)   .bubble(el, id, {mine})   .banner(el, id)   .theme(el, id)
//   .apply(root, look, opts)   look = {deco, frame, plate, effect, bubble, banner, theme, frames:{area:id}, still}
//   Ohne Bewegung (look.still === true oder opts.static): keine Animationen, Effekt nur als ruhiges Endbild;
//   die data-cx-Flächen bekommen die Klasse cx-still (cosmetics.css).
(() => {
  "use strict";
  if (window.XyntalCosmetics) return;

  const ID_RE = /^[a-z0-9][a-z0-9.-]{0,47}$/;
  const ASSET_RE = /^\/assets\/cosmetics\/[a-z0-9][a-z0-9_@-]*(\/[a-z0-9][a-z0-9_@-]*)*\.(webp|avif|png)$/;
  const CLASS_RE = /^cx-[a-z0-9-]{1,40}$/;
  const VAR_RE = /^--[a-z0-9-]{1,40}$/;
  const COLOR_RE = /^#[0-9a-f]{6}$/i;
  const TYPES = ["avatarDecoration", "frame", "nameplate", "profileEffect", "messageStyle", "banner", "theme"];
  const AREAS = ["avatar", "card", "profile", "nameplate", "message", "banner", "publicPage"];
  const RECT = ["card", "profile", "nameplate", "message", "banner", "publicPage"];
  const DECO_FACTOR = 1.57;
  // Bild-Dekos: Innenkante des Rings (halb deckend, gemessen in den 512er-Bildern) liegt direkt am Profilbild,
  // ohne Lücke dazwischen (nico 09.12.). Faktor = 1,57 × 163 / Ringradius × 0,98.
  const DECO_FIT = { "noir.dornenrose.deko": 1.41, "noir.mondsichel.deko": 1.41, "noir.rabenschwinge.deko": 1.45, "noir.x-siegel.deko": 1.46 };

  const catalog = new Map();
  const registered = new Map();
  const packs = [];
  const registeredPacks = new Map();
  const state = new WeakMap();
  let loaded = false;

  // ---------- Prüfen ----------
  const validId = (id) => typeof id === "string" && ID_RE.test(id);
  const asset = (p) => (typeof p === "string" && ASSET_RE.test(p) && !p.includes("..") ? p : null);
  const num = (n) => typeof n === "number" && isFinite(n) && n >= 0;
  const hiRes = (p) => p.replace(/\.(webp|avif|png)$/, "@2x.$1");
  const img1 = (p) => `url("${p}")`;
  const imgSet = (p) => `image-set(url("${p}") 1x, url("${hiRes(p)}") 2x)`;

  function cleanFrame(f) {
    if (!f || typeof f !== "object") return null;
    const ins = f.insets, size = f.size;
    if (!Array.isArray(ins) || ins.length !== 4 || !ins.every(num)) return null;
    if (!Array.isArray(size) || size.length !== 2 || !size.every((n) => num(n) && n > 0)) return null;
    const out = { mode: ["nineSlice", "corners", "fit"].includes(f.mode) ? f.mode : "nineSlice", insets: ins.slice(), size: size.slice() };
    out.slice = asset(f.slice);
    if (Array.isArray(f.corners) && f.corners.length === 4 && f.corners.every(asset)) out.corners = f.corners.slice();
    out.hole = Array.isArray(f.hole) && f.hole.length === 4 && f.hole.every(num) ? f.hole.slice() : [ins[3], ins[0], size[0] - ins[1], size[1] - ins[2]];
    const rep = (v) => (["stretch", "round", "repeat", "space"].includes(v) ? v : "round");
    out.repeat = Array.isArray(f.repeat) ? [rep(f.repeat[0]), rep(f.repeat[1])] : ["round", "round"];
    const line = f.line || {};
    out.line = {
      color: COLOR_RE.test(line.color || "") ? line.color : "#8a8a8a",
      width: num(line.width) && line.width > 0 ? line.width : 0,
      offset: Array.isArray(line.offset) && line.offset.length === 4 && line.offset.every(num) ? line.offset.slice() : [ins[0] / 2, ins[1] / 2, ins[2] / 2, ins[3] / 2],
    };
    out.ornaments = (Array.isArray(f.ornaments) ? f.ornaments : []).filter((o) =>
      o && (o.edge === "top" || o.edge === "bottom") && asset(o.asset) && Array.isArray(o.box) && o.box.length === 4 && o.box.every(num)
      && Array.isArray(o.core) && o.core.length === 2 && o.core.every(num) && num(o.at) && o.at <= 1)
      .map((o) => ({ edge: o.edge, asset: o.asset, box: o.box.slice(), core: o.core.slice(), at: o.at }));
    return out;
  }

  function cleanItem(raw, source) {
    if (!raw || typeof raw !== "object" || !validId(raw.id) || !TYPES.includes(raw.type)) return null;
    const it = {
      id: raw.id,
      packId: validId(raw.packId) ? raw.packId : null,
      type: raw.type,
      name: typeof raw.name === "string" ? raw.name.slice(0, 80) : raw.id,
      source,
      areas: Array.isArray(raw.areas) ? raw.areas.filter((a) => AREAS.includes(a)) : [],
      animated: !!raw.animated,
      price: typeof raw.price === "string" ? raw.price.slice(0, 40) : "Gestaltungspaket",
      // Freigabe im Katalog: 'live' (im Store für alle) oder 'draft' (nur Admins). Ohne Angabe Entwurf, damit nichts
      // aus Versehen öffentlich wird. Maßgeblich ist der Server (setAccess, public.cosmetic_items).
      status: raw.status === "live" ? "live" : "draft",
    };
    if (source === "image") {
      it.asset = asset(raw.asset);
      if (!it.asset) return null;
      if (raw.frame) {
        it.frame = cleanFrame(raw.frame);
        if (!it.frame) return null;
        if (!it.frame.slice) it.frame.slice = it.asset;
      }
    } else {
      if (raw.component != null) it.component = String(raw.component).slice(0, 60);
      if (raw.className != null) {
        if (!CLASS_RE.test(raw.className)) return null;
        it.className = raw.className;
      }
      if (typeof raw.render === "function") it.render = raw.render;
      if (raw.vars && typeof raw.vars === "object") {
        it.vars = {};
        for (const [k, v] of Object.entries(raw.vars)) {
          if (VAR_RE.test(k) && (typeof v === "string" || typeof v === "number") && !/[;{}<>\\]|url\s*\(/i.test(String(v))) it.vars[k] = String(v).slice(0, 200);
        }
      }
    }
    return Object.freeze(it);
  }

  function cleanPack(p) {
    if (!p || typeof p !== "object" || !validId(p.id)) return null;
    return Object.freeze({
      id: p.id, name: typeof p.name === "string" ? p.name.slice(0, 80) : p.id,
      items: Object.freeze((Array.isArray(p.items) ? p.items : []).filter(validId).slice(0, 50)),
      price: typeof p.price === "string" ? p.price.slice(0, 40) : "Gestaltungspaket",
      collection: typeof p.collection === "string" ? p.collection.slice(0, 60) : "",
      blurb: typeof p.blurb === "string" ? p.blurb.slice(0, 160) : "",
      status: p.status === "live" ? "live" : "draft",
    });
  }

  // ---------- Katalog ----------
  const ready = fetch("/cosmetics.json", { credentials: "same-origin" })
    .then((r) => (r.ok ? r.json() : {}))
    .catch(() => ({}))
    .then((data) => {
      for (const raw of Array.isArray(data.items) ? data.items : []) {
        const it = cleanItem(raw, "image");
        if (it && !catalog.has(it.id)) catalog.set(it.id, it);
      }
      for (const raw of Array.isArray(data.packs) ? data.packs : []) {
        const p = cleanPack(raw);
        if (p && !packs.some((x) => x.id === p.id)) packs.push(p);
      }
      loaded = true;
      return api;
    });

  function get(id) {
    if (!validId(id)) return null;
    return catalog.get(id) || registered.get(id) || null;
  }

  function list(type) {
    const all = [...catalog.values(), ...registered.values()];
    return type ? all.filter((i) => i.type === type) : all;
  }

  function register(raw) {
    const it = cleanItem(raw, "code");
    if (!it || catalog.has(it.id) || registered.has(it.id)) return false;
    registered.set(it.id, it);
    return true;
  }

  function registerPack(raw) {
    const p = cleanPack(raw);
    if (!p || registeredPacks.has(p.id) || packs.some((x) => x.id === p.id)) return false;
    registeredPacks.set(p.id, p);
    return true;
  }

  function allPacks() {
    return [...packs, ...[...registeredPacks.values()].filter((p) => !packs.some((x) => x.id === p.id))];
  }

  // ---------- Freigabe (Entwurf / im Store) ----------
  // Der Server sagt, was freigegeben ist (get_cosmetics_access: live für alle, draft nur für Admins). Bis er
  // antwortet, gilt der status aus dem Katalog. Entwürfe sieht nur, wer Admin ist – angewendet werden sie
  // ohnehin nur dort, wo card_look_clean sie durchlässt (serverseitig).
  const access = { admin: false, live: null, draft: null };
  function setAccess(a) {
    const o = a && typeof a === "object" ? a : {};
    access.admin = o.admin === true;
    access.live = Array.isArray(o.live) ? new Set(o.live.filter(validId)) : null;
    access.draft = Array.isArray(o.draft) ? new Set(o.draft.filter(validId)) : null;
  }
  function isDraft(id) {
    const it = typeof id === "string" ? get(id) : id;
    if (!it) return true;
    if (access.live) return !access.live.has(it.id);
    return it.status !== "live";
  }
  const visible = (id) => access.admin || !isDraft(id);
  const packDraft = (p) => !p || p.items.length === 0 || p.items.every((i) => isDraft(i));
  const packVisible = (p) => access.admin || !packDraft(p);

  // Aufrufe vor dem Laden des Katalogs warten auf ready
  const later = (fn) => (...args) => {
    if (loaded) return fn(...args);
    ready.then(() => fn(...args));
    return undefined;
  };

  // ---------- Hilfen ----------
  function st(el) {
    let s = state.get(el);
    if (!s) state.set(el, (s = {}));
    return s;
  }

  // Ebenen brauchen einen positionierten Träger. :where(.cx-host) in cosmetics.css greift auch bei
  // noch nicht eingehängten Elementen; eine eigene position-Regel des Elements gewinnt.
  // Die Prüfung auf position: static läuft gesammelt einmal pro Bild (requestAnimationFrame): getComputedStyle direkt
  // nach dem Einhängen jeder Ebene erzwang sonst je Element eine Stil-Berechnung der ganzen Seite (lange Aufgaben im Store).
  const hostCheck = new Set();
  let hostRaf = 0;
  function host(el) {
    el.classList.add("cx-host");
    if (!el.isConnected) return;
    hostCheck.add(el);
    if (!hostRaf) hostRaf = requestAnimationFrame(() => {
      hostRaf = 0;
      const els = [...hostCheck];
      hostCheck.clear();
      const fix = els.filter((e) => e.isConnected && getComputedStyle(e).position === "static");
      fix.forEach((e) => { e.style.position = "relative"; });
    });
  }

  function layer(tag, cls) {
    const n = document.createElement(tag);
    n.className = cls;
    n.setAttribute("aria-hidden", "true");
    return n;
  }

  function sizeOf(el) {
    return { w: el.offsetWidth || el.getBoundingClientRect().width, h: el.offsetHeight || el.getBoundingClientRect().height };
  }

  function watch(el, s, fn) {
    let raf = 0;
    s.ro = new ResizeObserver(() => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(fn);
    });
    s.ro.observe(el);
    fn();
  }

  function drop(el, key) {
    const s = state.get(el);
    const part = s && s[key];
    if (!part) return;
    if (part.ro) part.ro.disconnect();
    if (part.undo) part.undo();
    for (const n of part.nodes || []) n.remove();
    s[key] = null;
  }

  function renderCode(it, ctx) {
    if (typeof it.render !== "function") return "";
    try {
      const html = it.render(ctx);
      return typeof html === "string" ? html : "";
    } catch {
      return "";
    }
  }

  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

  // ---------- Rahmen ----------
  // Ecken-Größe: wächst mit der Fläche, 24–72 px; Maßstab s bezieht sich auf die größte Ecke.
  function frameScale(f, w, h, fixedCorner) {
    const [T, R, B, L] = f.insets;
    const ref = Math.max(Math.min(T, L), Math.min(T, R), Math.min(B, L), Math.min(B, R), 1);
    const c = fixedCorner || clamp(Math.round((Math.min(w, h) * 0.22) / 4) * 4, 24, 72);
    let s = c / ref;
    if (!fixedCorner) s = Math.min(s, (w * 0.98) / (L + R), (h * 0.98) / (T + B));
    return s;
  }

  function pickMode(f, w, h) {
    if (f.corners && (f.mode === "corners" || w / h > 3 || h < 120)) return "corners";
    if (f.mode === "fit" && Math.abs(w / h / (f.size[0] / f.size[1]) - 1) <= 0.15) return "fit";
    return "nineSlice";
  }

  function layoutFrame(el, part) {
    const { it, root } = part;
    const f = it.frame;
    const { w, h } = sizeOf(el);
    if (!w || !h) return;
    const mode = part.mode || pickMode(f, w, h);
    const s = frameScale(f, w, h, part.fixedCorner);
    const key = `${mode}|${Math.round(w)}|${Math.round(h)}|${s.toFixed(4)}`;
    if (key === part.key) return;
    part.key = key;
    const [T, R, B, L] = f.insets;
    const [W, H] = f.size;
    root.textContent = "";
    root.dataset.mode = mode;
    const px = (v) => `${Math.round(v * 100) / 100}px`;

    if (mode === "fit") {
      const n = layer("i", "cx-f-fit");
      n.style.backgroundImage = imgSet(it.asset);
      root.append(n);
    } else if (mode === "nineSlice") {
      const n = layer("i", "cx-f-nine");
      n.style.borderWidth = `${px(T * s)} ${px(R * s)} ${px(B * s)} ${px(L * s)}`;
      n.style.borderImageSource = imgSet(f.slice);
      n.style.borderImageSlice = `${(T / H) * 100}% ${(R / W) * 100}% ${(B / H) * 100}% ${(L / W) * 100}%`;
      n.style.borderImageRepeat = f.repeat.join(" ");
      root.append(n);
    } else {
      const lw = s * Math.max(T, B) < 40 ? 1.5 : 2;
      const [oT, oR, oB, oL] = f.line.offset;
      const lines = [
        ["cx-f-l cx-f-lt", { left: px(L * s), right: px(R * s), top: px(oT * s - lw / 2), height: px(lw) }],
        ["cx-f-l cx-f-lb", { left: px(L * s), right: px(R * s), bottom: px(oB * s - lw / 2), height: px(lw) }],
        ["cx-f-l cx-f-ll", { top: px(T * s), bottom: px(B * s), left: px(oL * s - lw / 2), width: px(lw) }],
        ["cx-f-l cx-f-lr", { top: px(T * s), bottom: px(B * s), right: px(oR * s - lw / 2), width: px(lw) }],
      ];
      for (const [cls, css] of lines) {
        const n = layer("i", cls);
        Object.assign(n.style, css);
        n.style.backgroundColor = f.line.color;
        root.append(n);
      }
      const dims = [[L, T], [R, T], [L, B], [R, B]];
      ["tl", "tr", "bl", "br"].forEach((c, i) => {
        const n = layer("i", `cx-f-c cx-f-${c}`);
        n.style.width = px(dims[i][0] * s);
        n.style.height = px(dims[i][1] * s);
        n.style.backgroundImage = imgSet(f.corners[i]);
        root.append(n);
      });
    }
    if (mode !== "fit") {
      // Ornamente auf der Breite der Rahmen-Ebene verteilen: auf der Karte ragt sie seitlich über die Karte hinaus (--cx-o-*)
      const edge = (root.offsetWidth || w) - (L + R) * s;
      for (const o of f.ornaments) {
        const n = layer("i", "cx-f-orn");
        const seam = L * s + o.at * edge;
        n.style.width = px(o.box[2] * s);
        n.style.height = px(o.box[3] * s);
        n.style.left = px(seam - (o.core[0] + o.core[1] / 2) * s);
        n.style[o.edge === "top" ? "top" : "bottom"] = "0px";
        n.style.backgroundImage = imgSet(o.asset);
        root.append(n);
      }
    }
    // Innenabstand, ab dem der Rahmen frei ist (für Inhalt und Blasen-Fläche)
    const [x0, y0, x1, y1] = f.hole;
    let pads = [y0 * s, (W - x1) * s, (H - y1) * s, x0 * s];
    if (part.mirror) pads = [pads[0], pads[3], pads[2], pads[1]];
    ["t", "r", "b", "l"].forEach((k, i) => el.style.setProperty(`--cx-pad-${k}`, px(pads[i])));
    // Innenkante der Rahmen-Linie: bis hierhin darf eine Fläche (Karte) reichen, ohne Lücke zum Rahmen (nico 09.12.)
    let edges = f.line.offset.map((v, i) => Math.min(pads[i] / s, v + f.line.width / 2) * s);
    if (part.mirror) edges = [edges[0], edges[3], edges[2], edges[1]];
    ["t", "r", "b", "l"].forEach((k, i) => el.style.setProperty(`--cx-edge-${k}`, px(edges[i])));
    let ins = [T * s, R * s, B * s, L * s];
    if (part.mirror) ins = [ins[0], ins[3], ins[2], ins[1]];
    ["t", "r", "b", "l"].forEach((k, i) => el.style.setProperty(`--cx-ins-${k}`, px(ins[i])));
    el.style.setProperty("--cx-corner", px(Math.max(T, R, B, L) * s));
    if (part.onLayout) part.onLayout({ w, h, s, mode, pads });
  }

  function attachFrame(el, it, area, opts) {
    host(el);
    const root = layer("div", "cx-frame");
    root.dataset.cxArea = area;
    root.dataset.cxId = it.id;
    const part = { it, root, nodes: [root], mirror: !!opts.mirror, fixedCorner: opts.fixedCorner, mode: opts.mode, onLayout: opts.onLayout };
    if (it.source === "code") {
      root.classList.add("cx-frame-code");
      if (it.className) root.classList.add(it.className);
      // Code-Rahmen mit Ornamenten (Kirschblüte kb-*): festes Markup aus cosmetics-code.js, Bewegung stoppen
      // cx-still (cosmetics.css) und prefers-reduced-motion (cosmetics-code.css)
      if (typeof it.render === "function") root.insertAdjacentHTML("beforeend", renderCode(it, { area }));
      el.append(root);
      return part;
    }
    if (part.mirror) root.classList.add("is-mirror");
    el.append(root);
    watch(el, part, () => layoutFrame(el, part));
    return part;
  }

  function frame(el, id, area) {
    if (!(el instanceof Element)) return;
    drop(el, "frame");
    const it = get(id);
    if (!it || (it.type !== "frame" && it.type !== "messageStyle")) return;
    if (it.source === "image" && !it.frame) return;
    const where = RECT.includes(area) ? area : "card";
    if (!allowedIn(it, where)) return;
    st(el).frame = attachFrame(el, it, where, {});
  }
  // Rahmen nur auf Flächen, die das Teil in areas nennt (ohne areas: überall)
  const allowedIn = (it, area) => it.type !== "frame" || !it.areas.length || it.areas.includes(area);

  // ---------- Avatar-Deko ----------
  function deco(avatarEl, id, opts) {
    if (!(avatarEl instanceof Element)) return;
    drop(avatarEl, "deco");
    const it = get(id);
    if (!it || it.type !== "avatarDecoration") return;
    const still = !!(opts && opts.still);
    const box = layer("span", still ? "cx-deco cx-still" : "cx-deco");
    const art = layer("span", "cx-deco-art");
    box.dataset.cxId = it.id;
    box.append(art);
    // Kann die Deko nicht ins Element (Bild, oder es schneidet mit overflow ab), liegt sie als Geschwister daneben
    const ov = avatarEl.isConnected ? getComputedStyle(avatarEl).overflow : "";
    const leaf = /^(IMG|VIDEO|CANVAS|INPUT|SVG|PICTURE)$/i.test(avatarEl.tagName) || (!!ov && ov !== "visible");
    const anchor = leaf ? avatarEl.parentElement : avatarEl;
    if (!anchor) return;
    host(anchor);
    if (leaf) avatarEl.after(box);
    else avatarEl.append(box);
    const part = { nodes: [box], key: "" };
    // Eckiges Profilbild: statt des runden Rings der Rahmen desselben Pakets, eng ums Bild (nico 09.12.:
    // „wenn das Profilbild rund, dann Rand rund, wenn viereckig, dann viereckig“)
    const squareFrame = squareFrameFor(it);
    const layout = () => {
      const d = avatarEl.offsetWidth || avatarEl.getBoundingClientRect().width;
      if (!d) return;
      const small = d < 32;
      const square = !!squareFrame && !small && isSquare(avatarEl, d);
      const size = Math.round(d * (DECO_FIT[it.id] || DECO_FACTOR) * 100) / 100;
      const key = `${d}|${small}|${square}`;
      if (leaf) {
        // Liegt die Fläche in einem skalierten Vorfahren (Kartenneigung, Vorschau), sind Bildschirm-Pixel ≠ CSS-Pixel:
        // ohne Umrechnung säße die Deko um einige Pixel neben dem Profilbild (Matrix-Test, Handy).
        if (avatarEl.offsetParent === anchor) {
          box.style.left = `${avatarEl.offsetLeft + avatarEl.offsetWidth / 2}px`;
          box.style.top = `${avatarEl.offsetTop + avatarEl.offsetHeight / 2}px`;
        } else {
          const a = avatarEl.getBoundingClientRect(), p = anchor.getBoundingClientRect();
          const k = anchor.offsetWidth ? p.width / anchor.offsetWidth || 1 : 1;
          box.style.left = `${(a.left - p.left) / k - anchor.clientLeft + anchor.scrollLeft + a.width / k / 2}px`;
          box.style.top = `${(a.top - p.top) / k - anchor.clientTop + anchor.scrollTop + a.height / k / 2}px`;
        }
      }
      if (key === part.key) return;
      part.key = key;
      box.classList.toggle("is-small", small);
      box.classList.toggle("is-square", square);
      if (part.sq) { part.sq.ro && part.sq.ro.disconnect(); part.sq = null; }
      if (square) {
        box.textContent = "";
        art.style.backgroundImage = "";
        squareLayout(box, squareFrame, d, avatarEl, part);
        return;
      }
      box.style.width = box.style.height = `${size}px`;
      box.style.removeProperty("border-radius");
      if (!art.isConnected) { box.textContent = ""; box.append(art); }
      if (it.source === "image") {
        // klein: einfaches Bild ohne Animation
        art.style.backgroundImage = small ? img1(it.asset) : imgSet(it.asset);
        art.classList.toggle("cx-breathe", it.animated && !small && !still);
      } else {
        box.textContent = "";
        if (it.className) box.classList.add(it.className);
        box.insertAdjacentHTML("beforeend", renderCode(it, { size: d, small, area: "avatar", reduced: still }));
      }
    };
    watch(avatarEl, part, layout);
    if (leaf) {
      part.ro2 = new ResizeObserver(() => requestAnimationFrame(layout));
      part.ro2.observe(anchor);
      part.undo = () => part.ro2.disconnect();
    }
    st(avatarEl).deco = part;
  }

  // Rahmen-Teil aus demselben Paket wie die Deko (noir.x.deko → noir.x.rahmen, kol.x.deko → kol.x.rahmen)
  function squareFrameFor(it) {
    const p = allPacks().find((x) => x.items.includes(it.id)) || (it.packId && allPacks().find((x) => x.id === it.packId));
    const fid = p ? p.items.find((id) => { const f = get(id); return f && f.type === "frame"; }) : null;
    const f = fid && get(fid);
    if (!f || (f.source === "image" && !f.frame)) return null;
    return f;
  }
  function isSquare(el, d) {
    const r = getComputedStyle(el).borderTopLeftRadius || "";
    const v = r.endsWith("%") ? (parseFloat(r) / 100) * d : parseFloat(r) || 0;
    return v < d * 0.4;
  }
  // Eckige Fassung: Fläche = Profilbild + Rahmen-Streifen, die Innenkante der Rahmen-Linie liegt am Bild
  function squareLayout(box, f, d, avatarEl, part) {
    const r = getComputedStyle(avatarEl).borderTopLeftRadius || "0px";
    const rad = r.endsWith("%") ? (parseFloat(r) / 100) * d : parseFloat(r) || 0;
    let o = [4, 4, 4, 4];
    let fixedCorner = 0;
    if (f.source === "image") {
      const [T, R, B, L] = f.frame.insets;
      const ref = Math.max(Math.min(T, L), Math.min(T, R), Math.min(B, L), Math.min(B, R), 1);
      fixedCorner = Math.max(20, Math.round(d * 0.34));
      const s = fixedCorner / ref;
      const pads = [f.frame.hole[1], f.frame.size[0] - f.frame.hole[2], f.frame.size[1] - f.frame.hole[3], f.frame.hole[0]];
      o = f.frame.line.offset.map((v, i) => Math.min(pads[i], v + f.frame.line.width / 2) * s);
    }
    const w = d + o[1] + o[3], h = d + o[0] + o[2];
    box.style.width = `${w}px`;
    box.style.height = `${h}px`;
    // Mitte des Kastens = Mitte des Profilbilds plus Versatz durch ungleiche Streifen
    box.style.marginLeft = `${(o[1] - o[3]) / 2}px`;
    box.style.marginTop = `${(o[2] - o[0]) / 2}px`;
    box.style.borderRadius = `${rad + Math.max(...o)}px`;
    const fr = attachFrame(box, f, "profile", { fixedCorner, mode: "nineSlice" });
    part.sq = fr;
    if (fr.root) fr.root.style.setProperty("--cx-o-t", `${o[0]}px`);
  }

  // ---------- Profil-Effekte: höchstens einer läuft im sichtbaren Bereich ----------
  const fx = new Set();
  let fxIO = null;
  const FX_SHOW_MS = 3000;

  function fxUpdate() {
    const vis = [...fx].filter((p) => p.visible && !p.static)
      .sort((a, b) => (a.el.compareDocumentPosition(b.el) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));
    const live = vis[0] || null;
    for (const p of fx) {
      const on = p === live;
      if (on && !p.box.classList.contains("is-live")) {
        p.box.classList.toggle("is-replay", !!p.played);
        // Einmal abspielen, danach ganz ausblenden (nico 08.12.: nicht im Hintergrund stehen lassen)
        if (!p.played) p.timer = setTimeout(() => p.box.classList.add("is-done"), FX_SHOW_MS);
        p.played = true;
      }
      p.box.classList.toggle("is-live", on);
    }
  }

  function effect(cardEl, id, opts) {
    if (!(cardEl instanceof Element)) return;
    drop(cardEl, "effect");
    const it = get(id);
    if (!it || it.type !== "profileEffect") return;
    const o = opts || {};
    host(cardEl);
    const box = layer("div", "cx-effect");
    box.dataset.cxId = it.id;
    if (it.source === "image") {
      const art = layer("i", "cx-effect-art");
      art.style.backgroundImage = imgSet(it.asset);
      box.append(art);
    } else {
      if (it.className) box.classList.add(it.className);
      const { w, h } = sizeOf(cardEl);
      // ruhig (static): Code-Effekte zeigen ihr Endbild, ohne Bewegung
      box.insertAdjacentHTML("beforeend", renderCode(it, { area: "card", static: !!o.static, reduced: !!o.static, width: w, height: h }));
    }
    cardEl.append(box);
    const part = { nodes: [box], el: cardEl, box, static: !!o.static || !it.animated, visible: false };
    if (part.static) box.classList.add("is-static", "is-done");
    else {
      if (!fxIO) {
        fxIO = new IntersectionObserver((entries) => {
          for (const e of entries) for (const p of fx) if (p.el === e.target) p.visible = e.isIntersecting;
          fxUpdate();
        });
      }
      fx.add(part);
      fxIO.observe(cardEl);
      part.undo = () => {
        clearTimeout(part.timer);
        fx.delete(part);
        fxIO.unobserve(cardEl);
        fxUpdate();
      };
    }
    st(cardEl).effect = part;
  }

  // ---------- Namensschild ----------
  function plate(el, id, opts) {
    if (!(el instanceof Element)) return;
    drop(el, "plate");
    const it = get(id);
    if (!it || it.type !== "nameplate") return;
    host(el);
    el.classList.add("cx-iso", "cx-has-plate");
    const box = layer("div", "cx-plate");
    box.dataset.cxId = it.id;
    if (it.source === "image") {
      const art = layer("i", "cx-plate-art");
      art.style.backgroundImage = imgSet(it.asset);
      box.append(art);
    } else {
      if (it.className) box.classList.add(it.className);
      box.insertAdjacentHTML("beforeend", renderCode(it, { area: "nameplate", reduced: !!(opts && opts.still) }));
    }
    el.prepend(box);
    st(el).plate = { nodes: [box], undo: () => el.classList.remove("cx-has-plate") };
  }

  // ---------- Sprechblase ----------
  function bubble(el, id, opts) {
    if (!(el instanceof Element)) return;
    drop(el, "bubble");
    const it = get(id);
    if (!it || it.type !== "messageStyle") return;
    const mine = !!(opts && opts.mine);
    host(el);
    el.classList.add("cx-iso", "cx-bubble");
    el.classList.toggle("is-mine", mine);
    const bg = layer("i", "cx-bubble-bg");
    el.prepend(bg);
    let part;
    if (it.source === "code") {
      part = attachFrame(el, it, "message", {});
      part.root.classList.toggle("is-mirror", mine);
    } else {
      part = attachFrame(el, it, "message", {
        mirror: mine,
        fixedCorner: 28,
        onLayout: ({ s }) => {
          const [T, R, B, L] = it.frame.insets;
          el.style.minWidth = `${Math.ceil((L + R) * s)}px`;
          el.style.minHeight = `${Math.ceil((T + B) * s * 0.9)}px`;
          // Die Textfläche füllt den Rahmen bis an seine Linie (nico 09.12.: keine leere Fläche zwischen Blase und Rahmen)
          let fill = it.frame.line.offset.map((v) => v * s);
          if (mine) fill = [fill[0], fill[3], fill[2], fill[1]];
          ["t", "r", "b", "l"].forEach((k, i) => el.style.setProperty(`--cx-fill-${k}`, `${Math.round(fill[i] * 100) / 100}px`));
        },
      });
    }
    part.nodes.push(bg);
    part.undo = () => {
      el.classList.remove("cx-bubble", "is-mine");
      el.style.minWidth = el.style.minHeight = "";
      for (const k of ["t", "r", "b", "l"]) { el.style.removeProperty(`--cx-pad-${k}`); el.style.removeProperty(`--cx-fill-${k}`); el.style.removeProperty(`--cx-edge-${k}`); el.style.removeProperty(`--cx-ins-${k}`); }
    };
    st(el).bubble = part;
  }

  // ---------- Banner ----------
  function banner(el, id, opts) {
    if (!(el instanceof Element)) return;
    drop(el, "banner");
    const it = get(id);
    if (!it || it.type !== "banner") return;
    host(el);
    el.classList.add("cx-iso");
    const box = layer("div", "cx-banner");
    box.dataset.cxId = it.id;
    if (it.source === "image") box.style.backgroundImage = imgSet(it.asset);
    else {
      if (it.className) box.classList.add(it.className);
      box.insertAdjacentHTML("beforeend", renderCode(it, { area: "banner", reduced: !!(opts && opts.still) }));
    }
    el.prepend(box);
    st(el).banner = { nodes: [box] };
  }

  // ---------- Farbthema ----------
  function theme(el, id) {
    if (!(el instanceof Element)) return;
    drop(el, "theme");
    const it = get(id);
    if (!it || it.type !== "theme") return;
    const vars = Object.keys(it.vars || {});
    for (const k of vars) el.style.setProperty(k, it.vars[k]);
    if (it.className) el.classList.add(it.className);
    el.dataset.cxTheme = it.id;
    st(el).theme = {
      nodes: [],
      undo: () => {
        for (const k of vars) el.style.removeProperty(k);
        if (it.className) el.classList.remove(it.className);
        delete el.dataset.cxTheme;
      },
    };
  }

  // ---------- Komplettes Aussehen anwenden ----------
  function apply(root, look, opts) {
    if (!(root instanceof Element) && !(root instanceof Document)) return;
    const lk = look && typeof look === "object" ? look : {};
    const o = opts || {};
    const frames = lk.frames && typeof lk.frames === "object" ? lk.frames : {};
    const pick = (v) => (validId(v) && get(v) ? v : null);
    const pickFrame = (v, area) => (pick(v) && allowedIn(get(v), area) ? v : null);
    const still = !!o.static || lk.still === true;
    const els = [...root.querySelectorAll("[data-cx]")];
    if (root instanceof Element && root.hasAttribute("data-cx")) els.unshift(root);
    for (const el of els) {
      const area = el.getAttribute("data-cx");
      el.classList.toggle("cx-still", still);
      if (area === "avatar") deco(el, pick(lk.deco), { still });
      else if (area === "message") {
        const ov = pickFrame(frames.message, "message");
        if (ov) {
          bubble(el, null);
          frame(el, ov, "message");
        } else {
          frame(el, null);
          const mine = o.mine || el.dataset.cxMine === "1" || el.dataset.cxMine === "true";
          bubble(el, pick(lk.bubble), { mine });
        }
      } else if (area === "nameplate") {
        // data-cx-noplate: Rahmen um die Namensleiste ja, Namensschild nein (Karte; das Schild zeigen die Chats, nico 09.12.)
        plate(el, el.hasAttribute("data-cx-noplate") ? null : pick(lk.plate), { still });
        frame(el, pickFrame(frames.nameplate, "nameplate"), "nameplate");
      } else if (area === "banner") {
        banner(el, pick(lk.banner), { still });
        frame(el, pickFrame(frames.banner, "banner"), "banner");
      } else if (area === "card" || area === "profile" || area === "publicPage") {
        theme(el, pick(lk.theme));
        frame(el, pickFrame(frames[area], area) || pickFrame(lk.frame, area), area);
        effect(el, pick(lk.effect), { static: still });
      }
    }
  }

  const api = Object.freeze({
    ready,
    get,
    list,
    packs: allPacks,
    register,
    registerPack,
    setAccess,
    isAdmin: () => access.admin,
    isDraft,
    visible,
    packDraft,
    packVisible,
    frame: later(frame),
    deco: later(deco),
    effect: later(effect),
    plate: later(plate),
    bubble: later(bubble),
    banner: later(banner),
    theme: later(theme),
    apply: later(apply),
  });
  window.XyntalCosmetics = api;

  // Warteschlange von Skripten, die vor der Engine geladen wurden, abarbeiten und leeren
  const queue = window.XyntalCosmeticsQueue;
  if (Array.isArray(queue)) {
    for (const entry of queue.splice(0)) {
      if (!entry || typeof entry !== "object") continue;
      if (entry.kind === "pack") registerPack(entry);
      else if (entry.kind === "item") register(entry);
    }
  }
  window.XyntalCosmeticsQueue = [];
})();
