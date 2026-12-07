// Testmatrix für die Rahmen-Engine (cosmetics-test.html, intern, nirgends verlinkt).
// Lädt optional /cosmetics-code.js und /cosmetics-code.css (Code-Teile) und zeigt sie mit an.
(() => {
  "use strict";
  const X = window.XyntalCosmetics;
  const root = document.getElementById("t-root");
  const AREAS = ["card", "profile", "nameplate", "message", "banner", "publicPage"];
  const AV_SIZES = [24, 32, 48, 96, 140, 168];

  const el = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  };

  function loadOptional() {
    const css = document.createElement("link");
    css.rel = "stylesheet";
    css.href = "/cosmetics-code.css";
    css.onerror = () => css.remove();
    document.head.append(css);
    return new Promise((resolve) => {
      const s = document.createElement("script");
      s.src = "/cosmetics-code.js";
      s.onload = () => resolve(true);
      s.onerror = () => { s.remove(); resolve(false); };
      document.head.append(s);
    });
  }

  function content(area) {
    const c = el("div", "t-content");
    c.dataset.testContent = "";
    if (area === "nameplate" || area === "message") {
      const b = el("button", null, area === "message" ? "Hallo, wie läuft's?" : "Mia Berger");
      b.type = "button";
      c.append(b);
    } else {
      c.append(el("strong", null, "Mia Berger"));
      if (area !== "banner") c.append(el("span", null, "Gründerin · baut gerade ein Lern-Startup"));
      const b = el("button", null, "Vernetzen");
      b.type = "button";
      c.append(b);
    }
    return c;
  }

  function matrix(sec, frames) {
    const g = el("div", "t-grid");
    g.append(el("div", "t-head", "Rahmen \\ Area"));
    for (const a of AREAS) g.append(el("div", "t-head", a));
    for (const it of frames) {
      g.append(el("div", "t-label", `${it.name} (${it.type}${it.source === "code" ? ", Code" : ""})`));
      for (const a of AREAS) {
        const cell = el("div", "t-cell");
        cell.dataset.area = a;
        cell.dataset.cell = it.id;
        cell.append(content(a));
        g.append(cell);
        X.frame(cell, it.id, a);
      }
    }
    sec.append(g);
  }

  function avatars(sec, decos) {
    for (const it of decos) {
      sec.append(el("h2", null, it.name));
      const row = el("div", "t-row");
      for (const s of AV_SIZES) {
        const w = el("div", "t-avwrap");
        const av = el("div", "t-av", s >= 32 ? "MB" : "");
        av.style.width = av.style.height = `${s}px`;
        av.style.fontSize = `${Math.round(s * 0.36)}px`;
        av.dataset.avatar = String(s);
        w.append(av, el("small", null, `${s} px`));
        row.append(w);
      }
      // Bild-Avatar: Deko liegt dann als Geschwister daneben
      const w = el("div", "t-avwrap");
      const img = el("img", "t-av");
      img.src = "/apple-touch-icon.png";
      img.alt = "";
      img.width = img.height = 64;
      img.dataset.avatar = "64";
      w.append(img, el("small", null, "64 px (img)"));
      row.append(w);
      sec.append(row);
      row.querySelectorAll("[data-avatar]").forEach((av) => X.deco(av, it.id));
    }
  }

  function effects(sec, list) {
    const row = el("div", "t-row");
    for (const it of list) {
      const card = el("div", "t-fx");
      card.dataset.effect = it.id;
      card.append(el("strong", null, it.name), el("span", null, "Karte mit Profil-Effekt"));
      const b = el("button", null, "Vernetzen");
      b.type = "button";
      card.append(b);
      row.append(card);
      X.effect(card, it.id);
    }
    sec.append(row);
  }

  function plates(sec, list) {
    const row = el("div", "t-row");
    for (const it of list) {
      const p = el("div", "t-plate");
      p.dataset.plate = it.id;
      const av = el("div", "t-av", "MB");
      av.style.width = av.style.height = "34px";
      const txt = el("div");
      txt.append(el("b", null, "Mia Berger"), el("small", null, it.name));
      p.append(av, txt);
      row.append(p);
      X.plate(p, it.id);
    }
    sec.append(row);
  }

  function banners(sec, list) {
    const row = el("div", "t-row");
    for (const it of list) {
      const b = el("div", "t-banner");
      b.dataset.banner = it.id;
      b.append(el("strong", null, it.name));
      row.append(b);
    }
    sec.append(row);
    row.querySelectorAll("[data-banner]").forEach((b) => X.banner(b, b.dataset.banner));
  }

  function themes(sec, list) {
    const row = el("div", "t-row");
    for (const it of list) {
      const c = el("div", "t-theme");
      c.dataset.theme = it.id;
      c.append(el("strong", null, it.name), el("span", null, "Karte mit Farbthema"));
      row.append(c);
    }
    sec.append(row);
    row.querySelectorAll("[data-theme]").forEach((c) => X.theme(c, c.dataset.theme));
  }

  const SHORT = "Klingt gut!";
  const LONG = "Ich hab mir dein Projekt angeschaut – wenn du magst, können wir nächste Woche kurz telefonieren und schauen, wo ich dir mit Vertrieb und den ersten Kunden helfen kann.";

  function bubbles(sec, list) {
    for (const it of list) {
      sec.append(el("h2", null, it.name));
      const chat = el("div", "t-chat");
      for (const [txt, mine] of [[SHORT, false], [LONG, false], [SHORT, true], [LONG, true]]) {
        const m = el("div", `t-msg${mine ? " is-mine" : ""}`);
        m.dataset.bubble = it.id;
        m.append(el("span", null, txt));
        chat.append(m);
        X.bubble(m, it.id, { mine });
      }
      sec.append(chat);
    }
  }

  function section(title, light, id) {
    const sec = el("section", `t-sec${light ? " is-light" : ""}`);
    sec.id = id;
    sec.append(el("h2", null, title));
    root.append(sec);
    return sec;
  }

  loadOptional().then(() => X.ready).then(() => {
    const frames = [...X.list("frame"), ...X.list("messageStyle")];
    matrix(section("Matrix Rahmen × Area – dunkel", false, "matrix-dark"), frames);
    matrix(section("Matrix Rahmen × Area – hell", true, "matrix-light"), frames);
    avatars(section("Avatar-Dekos", false, "decos"), X.list("avatarDecoration"));
    effects(section("Profil-Effekte", false, "effects"), X.list("profileEffect"));
    plates(section("Namensschilder – dunkel", false, "plates-dark"), X.list("nameplate"));
    plates(section("Namensschilder – hell", true, "plates-light"), X.list("nameplate"));
    bubbles(section("Sprechblasen – dunkel", false, "bubbles-dark"), X.list("messageStyle"));
    bubbles(section("Sprechblasen – hell", true, "bubbles-light"), X.list("messageStyle"));
    banners(section("Banner (Code-Teile)", false, "banners"), X.list("banner"));
    themes(section("Farbthemen", false, "themes"), X.list("theme"));
    document.documentElement.dataset.ready = "1";
  });
})();
