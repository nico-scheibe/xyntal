// Profil-Designs (Cosmetics) anzeigen: Karte (xcard.js), xyntal.com/name (u.js) und /meine-karte.
// Die Engine (cosmetics.js, cosmetics-code.js samt CSS) lädt erst, wenn ein look Design-Schlüssel enthält –
// Seiten ohne Designs laden nichts nach. Freigeschaltet wird nichts: get_card_look liefert die Schlüssel nur
// mit Gestaltungspaket (20270102120000_cosmetics_aussehen.sql), angezeigt wird, was kommt.
//
//   XyntalCardCosmetics.has(look)                  enthält der look Designs?
//   XyntalCardCosmetics.apply(root, look, opts)    Promise; opts: key (Effekt nur beim ersten Mal abspielen),
//                                                  static (keine Effekte, keine Animationen, z. B. für Listen)
//                                                  look.still === true („Ohne Bewegung“): keine Animationen,
//                                                  der Effekt steht gleich als ruhiges Endbild
//                                                  look.frames[Bereich] === 'none': kein Rahmen in diesem Bereich
//   XyntalCardCosmetics.clear(root)                Ebenen entfernen, Beobachter lösen (vor Neurendern/Verlassen)
(() => {
  "use strict";
  if (window.XyntalCardCosmetics) return;
  const V = "16";
  const KEYS = ["deco", "frame", "plate", "effect", "bubble", "banner", "theme"];
  const ID = /^[a-z0-9][a-z0-9.-]{0,47}$/;
  // Datenbank: frames.page – Engine: Fläche publicPage
  const FRAME_AREAS = [["card", "card"], ["profile", "profile"], ["nameplate", "nameplate"], ["message", "message"], ["banner", "banner"], ["page", "publicPage"], ["publicPage", "publicPage"]];
  const id = (v) => (typeof v === "string" && v !== "none" && ID.test(v) ? v : null);

  // frames[Bereich] === 'none': „Ohne Rahmen“ in diesem Bereich (auch auf der Karte, wenn 'frame' gesetzt ist).
  // Fehlt der Bereich: Karte = 'frame', alle anderen Bereiche ohne Rahmen.
  function normalize(look) {
    const lk = look && typeof look === "object" ? look : {};
    const out = { frames: {}, none: new Set() };
    for (const k of KEYS) if (id(lk[k])) out[k] = lk[k];
    const fr = lk.frames && typeof lk.frames === "object" ? lk.frames : {};
    for (const [from, to] of FRAME_AREAS) {
      if (out.frames[to] || out.none.has(to)) continue;
      if (fr[from] === "none") out.none.add(to);
      else if (id(fr[from])) out.frames[to] = fr[from];
    }
    if (out.frame && !out.frames.card && !out.none.has("card")) out.frames.card = out.frame;
    return out;
  }
  // Nur Kennungen, die es im Katalog geben kann (cosmetics.json: noir.*, banner.*, cosmetics-code.js: code.*, theme.*,
  // cosmetics-kollektionen.js: kol.*): unbekannte Kennungen laden die Engine nicht nach. Neue Präfixe hier ergänzen.
  const KNOWN = /^(noir|banner|code|theme|kol)\./;
  const has = (look) => {
    const n = normalize(look);
    return KEYS.some((k) => k !== "frame" && KNOWN.test(n[k] || "")) || Object.values(n.frames).some((v) => KNOWN.test(v));
  };

  // Feste Pfade; Skripte in fester Reihenfolge (Engine vor Code-Teilen)
  let loading = null;
  const add = (tag, props) => new Promise((ok, fail) => {
    const n = document.createElement(tag);
    Object.assign(n, props);
    n.onload = ok;
    n.onerror = () => { n.remove(); fail(new Error(props.src || props.href)); };
    document.head.append(n);
  });
  function load() {
    if (!loading) {
      const css = (href) => add("link", { rel: "stylesheet", href });
      const js = (src) => add("script", { src, async: false });
      loading = Promise.all([
        css(`/cosmetics.css?v=${V}`), css(`/cosmetics-code.css?v=${V}`), css(`/cosmetics-kollektionen.css?v=${V}`),
        css(`/card-cosmetics.css?v=${V}`),
        js(`/cosmetics.js?v=${V}`), js(`/cosmetics-code.js?v=${V}`), js(`/cosmetics-kollektionen.js?v=${V}`),
      ]).then(() => window.XyntalCosmetics.ready)
        .catch((err) => { loading = null; throw err; });
    }
    return loading;
  }

  const tokens = new WeakMap();
  const played = new Set();
  const avatars = (root) => [...root.querySelectorAll('[data-cx="avatar"]')].concat(root.matches && root.matches('[data-cx="avatar"]') ? [root] : []);

  function clear(root) {
    if (!root) return;
    tokens.set(root, {});
    const X = window.XyntalCosmetics;
    if (X && loading) X.apply(root, {});
    root.classList.remove("cx-still");
    avatars(root).forEach((a) => a.classList.remove("cx-av"));
  }

  function apply(root, look, opts) {
    if (!root) return Promise.resolve(false);
    const o = opts || {};
    if (!has(look)) { clear(root); return Promise.resolve(false); }
    const token = {};
    tokens.set(root, token);
    return load().then((X) => {
      if (tokens.get(root) !== token || !root.isConnected) return false;
      const n = normalize(look);
      // Rahmen (ohne Fläche) gehört nur zur Karte (in normalize schon nach frames.card übernommen);
      // Profil-Kopf, Namensleiste, Banner, Nachrichten und Seite nur mit eigenem Rahmen
      const fx = n.effect;
      delete n.none;
      delete n.frame;
      delete n.effect;
      const still = !!o.static || look.still === true;
      root.classList.toggle("cx-still", still);
      // Die Deko liegt neben dem Avatar statt darin: überlebt das Nachladen des Profilbilds und Formen mit clip-path
      avatars(root).forEach((a) => a.classList.add("cx-av"));
      X.apply(root, n, { static: still });
      // Effekt nur einmal: auf der ersten Karte, beim ersten Öffnen abgespielt, danach ruhig stehend.
      // Ohne Bewegung: gleich ruhig stehend.
      const card = root.matches && root.matches('[data-cx="card"]') ? root : root.querySelector('[data-cx="card"]');
      if (fx && card && !o.static) {
        X.effect(card, fx, { static: still || !!(o.key && played.has(o.key)) });
        if (o.key) played.add(o.key);
      }
      return true;
    }).catch(() => false);
  }

  window.XyntalCardCosmetics = Object.freeze({ has, apply, clear, load });
})();
