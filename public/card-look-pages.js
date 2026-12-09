// Profilseiten-Designs „Aurum“, „Atelier“, „Horizon“ (look.layout, Stufe 'item': einzeln gekauft, Migration
// 20270111120000_profilseiten_designs.sql). Nachgeladen von card-look.js, sobald eine Seite eines davon zeigt
// (Aussehen: card-look-pages.css).
//
// Gebaut wird nur aus den echten Angaben der Karte (get_public_card bzw. im Store die eigene Karte): Name, Rolle, Ort,
// Überschrift, Über mich, Ich biete / Ich suche, Skills, Links und Profilbild. Was fehlt, fällt weg – nichts wird erfunden.
// Auf xyntal.com/name liegt das Design als .lkp vorn in der Seite (.pf.has-lkp); Karte, Linkliste und Abschnitte der
// Standard-Seite bzw. die Baukasten-Fläche sind ausgeblendet, bleiben aber im DOM (Profilbild, Story-Bild, Statistik).
// Die Plattform-Knöpfe (Nachricht, Teilen, Melden, Aufrufe, Warteliste, Passung) bleiben echt und stehen im Kontakt-Teil.
//
// Effekte, die der Maus folgen, nur mit Maus (pointer: fine); Dauerbewegung (Laufband, Polaroids, Filmkorn) nur mit
// Maus; bei „weniger Bewegung“ und look.still nichts davon. Texte liegen immer über Flächen und Effekten.
//
//   XyntalLookPages.LAYOUTS                  ['aurum', 'atelier', 'horizon']
//   XyntalLookPages.mount(root, layout, card, opts)   auf der Profilseite (u.js über XyntalLook.apply)
//   XyntalLookPages.unmount(root)
//   XyntalLookPages.preview(el, layout, card, opts)   Vorschau im Store (Links ohne Ziel, nichts Plattform-Echtes)
(() => {
  "use strict";
  if (window.XyntalLookPages) return;
  const LAYOUTS = ["aurum", "atelier", "horizon"];
  const t = (de) => (window.XyntalI18n ? window.XyntalI18n.t(de) : de);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const mq = (q) => !!(window.matchMedia && matchMedia(q).matches);
  const reduced = () => mq("(prefers-reduced-motion: reduce)");
  const finePointer = () => mq("(hover: hover) and (pointer: fine)");
  const UUID = /^[0-9a-f-]{36}$/;
  const SAFE = /^https?:\/\/[^\s]+$/i;
  const text = (s) => (s && String(s).trim() ? String(s).trim() : "");
  const hostOf = (u) => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return ""; } };
  const isOwnSite = (u) => /^(www\.)?xyntal\.(de|com)$/i.test(hostOf(u));
  const sameUrl = (a, b) => { const k = (u) => { try { const x = new URL(u); return `${x.hostname.replace(/^www\./, "")}${x.pathname.replace(/\/+$/, "")}${x.search}`.toLowerCase(); } catch { return u; } }; return k(a) === k(b); };
  const icon = (key) => (window.XyntalLinkIcons ? window.XyntalLinkIcons.svg(key) : "");
  const ARROW = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 17L17 7M9 7h8v8"/></svg>';
  const CHEV_L = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M15 18l-6-6 6-6"/></svg>';
  const CHEV_R = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M9 6l6 6-6 6"/></svg>';
  const DOWN = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 5v14M6 13l6 6 6-6"/></svg>';

  // ---------- Angaben der Karte (wie u.js: Links, Steckbrief) ----------
  // Links: eigene Einträge (Link oder reiner Text), sonst LinkedIn, Instagram und Website aus Profil und Karte
  function linkItems(c) {
    const own = Array.isArray(c.links) ? c.links.filter((l) => l && text(l.url) && text(l.title)) : [];
    const p = c.profile || {};
    const list = own.length ? own.map((l) => ({ title: text(l.title), url: text(l.url), icon: l.icon, id: l.id }))
      : [["LinkedIn", p.linkedin, "linkedin"], ["Instagram", p.instagram, "instagram"], ["Website", p.website, "globe"], ["Website", c.link, "globe"]]
        .map(([title, url, ic]) => ({ title, url: SAFE.test(url || "") ? url : "", icon: ic }))
        .filter((l) => l.url && !isOwnSite(l.url))
        .filter((l, i, a) => a.findIndex((x) => sameUrl(x.url, l.url)) === i);
    return list.slice(0, 12).map((l) => {
      const href = SAFE.test(l.url) ? l.url : "";
      return { title: l.title, url: l.url, href, host: href ? hostOf(href) : l.url, icon: l.icon || (href && window.XyntalLinkIcons ? window.XyntalLinkIcons.guess(href) : "link"),
        id: l.id && UUID.test(l.id) ? l.id : "" };
    });
  }
  function model(c, o) {
    c = c || {};
    const p = c.profile || {};
    const name = text(c.name);
    const words = name.split(/\s+/).filter(Boolean);
    const headline = text(p.headline || c.pitch);
    const pitch = text(c.pitch);
    const hours = Number(c.hours) || 0;
    const role = c.role ? t(c.role) : "", city = text(c.city), mode = c.mode ? t(c.mode) : "";
    return {
      name, first: words[0] || name, lead: words.length > 1 ? words.slice(0, -1).join(" ") : "", last: words.length > 1 ? words[words.length - 1] : name,
      handle: text(c.handle), headline, pitch: pitch && pitch !== headline ? pitch : "",
      about: text(p.about), offer: text(p.offer), seek: text(p.seek),
      skills: (Array.isArray(c.skills) ? c.skills : []).map(text).filter(Boolean).slice(0, 16),
      role, city, looking: c.looking ? t(c.looking) : "",
      kicker: [role, city].filter(Boolean).join(" · "),
      facts: [["Rolle", role], ["Sucht", c.looking ? t(c.looking) : ""], ["Zeit", hours > 0 ? t(`${hours} Std./Woche`) : ""], ["Ort", [city, mode].filter(Boolean).join(" · ")]].filter(([, v]) => v),
      links: linkItems(c),
      portrait: !!(o && (o.portraitHtml || o.portraitFrom)),
      preview: !!(o && o.preview),
    };
  }

  // ---------- Bausteine ----------
  const nameHtml = (d, cls) => (d.lead ? `${esc(d.lead)} <em class="${cls}">${esc(d.last)}</em>` : `<em class="${cls}">${esc(d.last)}</em>`);
  // Links: echte Ziele auf der Seite (mit Klick-Statistik über data-link-id in u.js), in der Vorschau ohne Ziel
  function linkTag(d, l, cls, inner, extra = "") {
    if (d.preview) return `<span class="${cls}"${extra}>${inner}</span>`;
    if (l.href) return `<a class="${cls}" href="${esc(l.href)}"${l.id ? ` data-link-id="${esc(l.id)}"` : ""} target="_blank" rel="noopener noreferrer nofollow"${extra}>${inner}</a>`;
    // reiner Text (z. B. „Username: xyntal“): Tippen kopiert (u.js, [data-copy-text])
    return `<button type="button" class="${cls}" data-copy-text="${esc(l.url)}"${l.id ? ` data-link-id="${esc(l.id)}"` : ""} aria-label="${esc(l.title)}: ${esc(l.url)} – ${esc(t("kopieren"))}"${extra}>${inner}<span class="lp-copied lkp-copied" aria-live="polite"></span></button>`;
  }
  const anchor = (d, id, label) => (d.preview ? `<span class="lkp-nav-a">${esc(t(label))}</span>` : `<a class="lkp-nav-a" href="#${id}">${esc(t(label))}</a>`);
  const portraitSlot = (cls) => `<div class="${cls}" data-lkp-portrait></div>`;
  // Überschrift mit einem kursiven Wort: *Wort* im (übersetzten) Text
  const emph = (key, cls) => esc(t(key)).replace(/\*([^*]+)\*/, `<em class="${cls}">$1</em>`);
  const contactHead = (d, cls) => `<h2 class="${cls}">${esc(t("Mit {name} in Kontakt kommen")).replace("{name}", `<em>${esc(d.first)}</em>`)}</h2>`;
  // In der Vorschau stehen statt der echten Plattform-Knöpfe zwei ruhige Platzhalter in Knopf-Form
  const previewActions = () => `<div class="lkp-fake-actions" aria-hidden="true"><span class="lkp-fake is-primary">${esc(t("Nachricht schreiben"))}</span><span class="lkp-fake">${esc(t("Profil teilen"))}</span></div>`;
  const nav = (d, items) => (items.length ? `<nav class="lkp-nav" aria-label="${esc(t("Seitennavigation"))}">${items.map(([id, label]) => anchor(d, id, label)).join("")}</nav>` : "");

  // ---------- Aurum ----------
  function aurum(d) {
    const works = d.links;
    const steps = [["Über mich", d.about], ["Ich biete", d.offer], ["Ich suche", d.seek]].filter(([, v]) => v);
    const navItems = [works.length && ["lkp-arbeiten", "Arbeiten"], steps.length && ["lkp-weise", "Über mich"], ["lkp-kontakt", "Kontakt"]].filter(Boolean);
    const work = (l, i) => linkTag(d, l, `lkp-work${i === 0 ? " is-main" : ""}`, `
        <span class="lkp-work-art" aria-hidden="true"><span class="lkp-work-ico">${icon(l.icon)}</span></span>
        <span class="lkp-foil" aria-hidden="true"></span>
        <span class="lkp-work-cap"><span class="lkp-work-meta"><small data-no-i18n>${String(i + 1).padStart(2, "0")} · ${esc(l.host)}</small><b data-no-i18n>${esc(l.title)}</b></span>
        ${l.href ? `<span class="lkp-work-go" aria-hidden="true">${ARROW}</span>` : ""}</span>`, ' data-lkp-work');
    const marquee = d.skills.length ? `<div class="lkp-marquee" aria-label="${esc(t("Skills"))}"><div class="lkp-marquee-track">
        <ul class="lkp-marquee-list" data-no-i18n>${d.skills.map((s) => `<li>${esc(s)}</li>`).join("")}</ul>
        <ul class="lkp-marquee-list is-copy" aria-hidden="true" data-no-i18n>${d.skills.map((s) => `<li>${esc(s)}</li>`).join("")}</ul></div></div>` : "";
    return `<div class="lkp lkp--aurum" data-lkp="aurum"><div class="lkp-in">
      <div class="lkp-glow" aria-hidden="true"></div><div class="lkp-dots" aria-hidden="true"></div>
      <header class="lkp-top lkp-wrap"><span class="lkp-brand" data-no-i18n>${esc(d.name)}</span>
        <div class="lkp-top-r">${nav(d, navItems)}${d.looking ? `<span class="lkp-pill"><i aria-hidden="true"></i>${esc(t("Sucht"))}: <span data-no-i18n>${esc(d.looking)}</span></span>` : ""}</div></header>
      <section class="lkp-hero lkp-wrap">
        <div class="lkp-hero-text">
          ${d.kicker ? `<p class="lkp-kicker" data-no-i18n>${esc(d.kicker)}</p>` : ""}
          <h1 class="lkp-h1" data-no-i18n>${nameHtml(d, "lkp-gold")}</h1>
          <svg class="lkp-line" viewBox="0 0 360 40" aria-hidden="true"><path pathLength="1" d="M4 28 C 70 6, 140 34, 210 18 S 320 10, 356 22"/></svg>
          ${d.headline ? `<p class="lkp-lead" data-no-i18n>${esc(d.headline)}</p>` : ""}
          <div class="lkp-ctas">${works.length ? (d.preview ? `<span class="lkp-btn is-gold">${esc(t("Arbeiten ansehen"))}</span>` : `<a class="lkp-btn is-gold" href="#lkp-arbeiten">${esc(t("Arbeiten ansehen"))}</a>`) : ""}
            ${d.preview ? `<span class="lkp-btn">${esc(t("Kontakt aufnehmen"))}</span>` : `<a class="lkp-btn" href="#lkp-kontakt">${esc(t("Kontakt aufnehmen"))}</a>`}</div>
        </div>
        ${d.portrait ? `<div class="lkp-portrait-wrap"><div class="lkp-portrait" data-lkp-tilt>${portraitSlot("lkp-pic")}<span class="lkp-sheen" aria-hidden="true"></span>
          ${d.pitch ? `<div class="lkp-now"><small>${esc(t("Gerade dabei"))}</small><b data-no-i18n>${esc(d.pitch)}</b></div>` : ""}</div></div>` : ""}
      </section>
      ${marquee}
      ${works.length ? `<section class="lkp-sec lkp-wrap" id="lkp-arbeiten"><div class="lkp-sec-head"><h2 class="lkp-h2">${emph("Ausgewählte *Arbeiten*", "lkp-gold")}</h2>
        <span class="lkp-hint" data-no-i18n>(${String(works.length).padStart(2, "0")})</span></div>
        <div class="lkp-works${works.length === 1 ? " is-one" : ""}">${work(works[0], 0)}${works.length > 1 ? `<div class="lkp-works-side">${works.slice(1).map((l, i) => work(l, i + 1)).join("")}</div>` : ""}</div></section>` : ""}
      ${steps.length ? `<section class="lkp-sec lkp-wrap" id="lkp-weise"><h2 class="lkp-h2">${emph("So arbeite *ich*", "lkp-gold")}</h2>
        <div class="lkp-steps">${steps.map(([k, v], i) => `<div class="lkp-step${i === 0 ? " is-first" : ""}"><span class="lkp-step-no" aria-hidden="true">${String(i + 1).padStart(2, "0")}</span><h3>${esc(t(k))}</h3><p data-no-i18n>${esc(v)}</p></div>`).join("")}</div></section>` : ""}
      <section class="lkp-contact" id="lkp-kontakt"><div class="lkp-wrap">${contactHead(d, "lkp-h2 lkp-h2--xl")}${d.preview ? previewActions() : ""}</div></section>
    </div></div>`;
  }

  // ---------- Atelier ----------
  const INK = ["#9C4526", "#2F4A3A", "#1F2F4F", "#6B4E2E", "#4A2F45"];
  function atelier(d) {
    const rows = d.links;
    const notes = [["Ich biete", d.offer], ["Ich suche", d.seek]].filter(([, v]) => v);
    const hasAbout = d.about || notes.length || d.skills.length;
    const navItems = [rows.length && ["lkp-index", "Arbeiten"], hasAbout && ["lkp-ueber", "Über mich"]].filter(Boolean);
    // Collage: Profilbild und bis zu zwei Links als Polaroids
    const polas = [];
    if (d.portrait) polas.push(`<figure class="lkp-pola is-pic">${portraitSlot("lkp-pola-img")}</figure>`);
    rows.slice(0, d.portrait ? 2 : 3).forEach((l, i) => polas.push(`<figure class="lkp-pola is-link" style="--ink:${INK[i % INK.length]}"><span class="lkp-pola-img" aria-hidden="true">${icon(l.icon)}</span><figcaption data-no-i18n>${esc(l.title)}</figcaption></figure>`));
    const row = (l, i) => linkTag(d, l, "lkp-row", `<span class="lkp-row-no" aria-hidden="true">${String(i + 1).padStart(2, "0")}</span>
        <span class="lkp-row-title" data-no-i18n>${esc(l.title)}</span><span class="lkp-row-host" data-no-i18n>${esc(l.host)}</span>
        <span class="lkp-row-go" aria-hidden="true">${l.href ? ARROW : ""}</span>`, ` data-lkp-row="${i}" style="--ink:${INK[i % INK.length]}"`);
    return `<div class="lkp lkp--atelier" data-lkp="atelier"><div class="lkp-in">
      <header class="lkp-top lkp-wrap"><span class="lkp-brand" data-no-i18n>${esc(d.name)}</span>${nav(d, navItems.concat([["lkp-kontakt", "Kontakt"]]))}</header>
      <section class="lkp-hero lkp-wrap${polas.length ? "" : " is-solo"}">
        <div class="lkp-hero-text">
          ${d.kicker ? `<p class="lkp-kicker" data-no-i18n>${esc(d.kicker)}</p>` : ""}
          <h1 class="lkp-h1" data-no-i18n>${nameHtml(d, "lkp-rust")}</h1>
          ${d.headline ? `<p class="lkp-lead" data-no-i18n>${esc(d.headline)}</p>` : ""}
          ${rows.length ? (d.preview ? `<span class="lkp-btn is-ink">${esc(t("Arbeiten ansehen"))}${DOWN}</span>` : `<a class="lkp-btn is-ink" href="#lkp-index">${esc(t("Arbeiten ansehen"))}${DOWN}</a>`) : ""}
        </div>
        ${polas.length ? `<div class="lkp-collage is-n${polas.length}" aria-hidden="true">${polas.join("")}</div>` : ""}
      </section>
      ${rows.length ? `<section class="lkp-sec lkp-wrap" id="lkp-index"><div class="lkp-sec-head"><h2 class="lkp-h2">${esc(t("Index"))}</h2></div>
        <div class="lkp-index" data-lkp-index>${rows.map(row).join("")}
          <div class="lkp-peek" aria-hidden="true"><span class="lkp-peek-no"></span><span class="lkp-peek-go"><span>${esc(t("Ansehen"))}</span>${ARROW}</span><small class="lkp-peek-host"></small></div></div></section>` : ""}
      ${hasAbout ? `<section class="lkp-about" id="lkp-ueber"><div class="lkp-wrap lkp-about-in${d.portrait ? "" : " is-solo"}">
        ${d.portrait ? portraitSlot("lkp-about-pic") : ""}
        <div class="lkp-about-text"><h2 class="lkp-h2">${esc(t("Hallo, ich bin"))} <em class="lkp-rust" data-no-i18n>${esc(d.name)}</em>.</h2>
          ${d.about ? `<p class="lkp-prose" data-no-i18n>${esc(d.about)}</p>` : ""}
          ${notes.length || d.skills.length ? `<div class="lkp-cols">${notes.map(([k, v]) => `<div><p class="lkp-label">${esc(t(k))}</p><p data-no-i18n>${esc(v)}</p></div>`).join("")}
            ${d.skills.length ? `<div><p class="lkp-label">${esc(t("Skills"))}</p><ul class="lkp-list" data-no-i18n>${d.skills.map((s) => `<li>${esc(s)}</li>`).join("")}</ul></div>` : ""}</div>` : ""}
        </div></div></section>` : ""}
      <section class="lkp-contact lkp-wrap" id="lkp-kontakt">${contactHead(d, "lkp-h2 lkp-h2--xl")}
        <div class="lkp-contact-row"><span data-no-i18n>xyntal.com/${esc(d.handle)}</span>${d.city ? `<span data-no-i18n>${esc(d.city)}</span>` : ""}</div>
        ${d.preview ? previewActions() : ""}</section>
    </div></div>`;
  }

  // ---------- Horizon ----------
  function horizon(d) {
    const frames = d.links;
    const facts = d.facts.concat(d.skills.length ? [["Skills", d.skills.join(", ")]] : []);
    const notes = [["Ich biete", d.offer], ["Ich suche", d.seek]].filter(([, v]) => v);
    const hasAbout = d.about || facts.length || notes.length;
    const navItems = [frames.length && ["lkp-filme", "Arbeiten"], hasAbout && ["lkp-ueber", "Über mich"], ["lkp-kontakt", "Kontakt"]].filter(Boolean);
    const frame = (l, i) => linkTag(d, l, "lkp-frame", `<span class="lkp-frame-pic" aria-hidden="true">${icon(l.icon)}<small data-no-i18n>${esc(l.host)}</small></span>
        <span class="lkp-frame-cap"><b data-no-i18n>${esc(l.title)}</b><small aria-hidden="true">${String(i + 1).padStart(2, "0")}A</small></span>`);
    return `<div class="lkp lkp--horizon" data-lkp="horizon"><div class="lkp-in">
      <section class="lkp-hero">
        ${d.portrait ? portraitSlot("lkp-still") : ""}
        <span class="lkp-vignette" aria-hidden="true"></span><span class="lkp-warm" aria-hidden="true"></span>
        <svg class="lkp-grain" aria-hidden="true" width="100%" height="100%"><filter id="lkp-grain-f"><feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="2" seed="1"><animate attributeName="seed" values="1;7;3;9;5;2" dur="0.5s" repeatCount="indefinite"/></feTurbulence><feColorMatrix type="saturate" values="0"/></filter><rect width="100%" height="100%" filter="url(#lkp-grain-f)"/></svg>
        <span class="lkp-bar is-top" aria-hidden="true"></span><span class="lkp-bar is-bottom" aria-hidden="true"></span>
        <header class="lkp-top"><div class="lkp-wrap lkp-top-in"><span class="lkp-brand" data-no-i18n>${esc(d.name.toUpperCase())}</span>${nav(d, navItems)}</div></header>
        <div class="lkp-title">
          <p class="lkp-kicker">${esc(t("Ein Profil von"))}</p>
          <h1 class="lkp-h1" data-no-i18n>${esc(d.name)}</h1>
          ${d.headline ? `<p class="lkp-lead" data-no-i18n>${esc(d.headline)}</p>` : ""}
        </div>
        <div class="lkp-bottom"><div class="lkp-wrap lkp-bottom-in"><span data-no-i18n>${esc([d.city, d.role].filter(Boolean).join(" · ").toUpperCase())}</span><span data-no-i18n>XYNTAL.COM/${esc(d.handle.toUpperCase())}</span></div></div>
      </section>
      ${frames.length ? `<section class="lkp-sec" id="lkp-filme"><div class="lkp-wrap lkp-sec-head"><div><p class="lkp-label">${esc(t("Links"))} · <span data-no-i18n>${String(frames.length).padStart(2, "0")}</span></p><h2 class="lkp-h2">${esc(t("Arbeiten"))}</h2></div>
        ${frames.length > 1 ? `<div class="lkp-strip-btns"><button type="button" class="lkp-round" data-lkp-strip="-1" aria-label="${esc(t("Zurück"))}">${CHEV_L}</button><button type="button" class="lkp-round is-on" data-lkp-strip="1" aria-label="${esc(t("Weiter"))}">${CHEV_R}</button></div>` : ""}</div>
        <div class="lkp-strip" data-lkp-strip-box tabindex="0" role="group" aria-label="${esc(t("Filmstreifen mit Links"))}"><div class="lkp-strip-film">${frames.map(frame).join("")}</div></div></section>` : ""}
      ${hasAbout ? `<section class="lkp-about" id="lkp-ueber"><div class="lkp-wrap lkp-about-in">
        <div class="lkp-about-text"><p class="lkp-label">${esc(t("Hinter der Kamera"))}</p>${d.about ? `<p class="lkp-prose" data-no-i18n>${esc(d.about)}</p>` : ""}
          ${notes.map(([k, v]) => `<p class="lkp-note"><b>${esc(t(k))}</b> <span data-no-i18n>${esc(v)}</span></p>`).join("")}</div>
        ${facts.length ? `<dl class="lkp-dl">${facts.map(([k, v]) => `<div><dt>${esc(t(k))}</dt><dd data-no-i18n>${esc(v)}</dd></div>`).join("")}</dl>` : ""}
      </div></section>` : ""}
      <section class="lkp-contact lkp-wrap" id="lkp-kontakt"><p class="lkp-label">${esc(t("Nächste Szene"))}</p>${contactHead(d, "lkp-h2 lkp-h2--xl")}${d.preview ? previewActions() : ""}</section>
    </div></div>`;
  }

  const RENDER = { aurum, atelier, horizon };
  const footHtml = (layout, d) => `<footer class="lkp-foot lkp-foot--${layout}" data-lkp-foot><div class="lkp-wrap lkp-foot-in"><span data-no-i18n>xyntal.com/${esc(d.handle)}</span><span>${esc(t("Design"))}: <span data-no-i18n>${esc(layout[0].toUpperCase() + layout.slice(1))}</span></span></div></footer>`;

  // ---------- Effekte ----------
  // Je Seite: Liste der Aufräum-Funktionen (Beobachter, Animation)
  function wire(el, layout, o) {
    const off = [];
    const still = !!(o && o.still) || reduced();
    if (still) el.classList.add("is-still");
    const moving = !still && finePointer();
    if (moving) el.classList.add("is-live");
    if (layout === "aurum" && moving) {
      const host = el.querySelector(".lkp-in");
      let raf = 0, last = null;
      const move = (e) => {
        if (e.pointerType && e.pointerType !== "mouse") return;
        last = e;
        if (raf) return;
        raf = requestAnimationFrame(() => {
          raf = 0;
          const r = host.getBoundingClientRect(), s = host.offsetWidth / Math.max(1, r.width);
          host.style.setProperty("--lx", `${Math.round((last.clientX - r.left) * s)}px`);
          host.style.setProperty("--ly", `${Math.round((last.clientY - r.top) * s)}px`);
          host.classList.add("is-lit");
          const tilt = el.querySelector("[data-lkp-tilt]");
          if (tilt) {
            const q = tilt.getBoundingClientRect();
            const x = (last.clientX - (q.left + q.width / 2)) / Math.max(1, r.width), y = (last.clientY - (q.top + q.height / 2)) / Math.max(1, r.height);
            tilt.style.setProperty("--rx", `${Math.max(-6, Math.min(6, -y * 14)).toFixed(2)}deg`);
            tilt.style.setProperty("--ry", `${Math.max(-8, Math.min(8, x * 18)).toFixed(2)}deg`);
            tilt.style.setProperty("--sx", `${Math.round(Math.max(0, Math.min(1, (last.clientX - q.left) / Math.max(1, q.width))) * 100)}%`);
          }
          const w = last.target && last.target.closest && last.target.closest("[data-lkp-work]");
          if (w) {
            const b = w.getBoundingClientRect();
            w.style.setProperty("--cx", `${Math.round(((last.clientX - b.left) / Math.max(1, b.width)) * 100)}%`);
            w.style.setProperty("--cy", `${Math.round(((last.clientY - b.top) / Math.max(1, b.height)) * 100)}%`);
          }
        });
      };
      const leave = () => { host.classList.remove("is-lit"); const tilt = el.querySelector("[data-lkp-tilt]"); if (tilt) { tilt.style.removeProperty("--rx"); tilt.style.removeProperty("--ry"); } };
      host.addEventListener("pointermove", move, { passive: true });
      host.addEventListener("pointerleave", leave);
      off.push(() => { cancelAnimationFrame(raf); host.removeEventListener("pointermove", move); host.removeEventListener("pointerleave", leave); });
    }
    if (layout === "atelier") {
      const box = el.querySelector("[data-lkp-index]");
      const peek = box && box.querySelector(".lkp-peek");
      if (box && peek && moving) {
        let raf = 0, last = null;
        const show = (e) => {
          if (e.pointerType && e.pointerType !== "mouse") return;
          last = e;
          if (raf) return;
          raf = requestAnimationFrame(() => {
            raf = 0;
            const row = last.target && last.target.closest && last.target.closest("[data-lkp-row]");
            const r = box.getBoundingClientRect(), s = box.offsetWidth / Math.max(1, r.width);
            peek.style.setProperty("--px", `${Math.round((last.clientX - r.left) * s)}px`);
            peek.style.setProperty("--py", `${Math.round((last.clientY - r.top) * s)}px`);
            if (!row) { box.classList.remove("is-peek"); box.querySelectorAll(".is-hot").forEach((n) => n.classList.remove("is-hot")); return; }
            if (!row.classList.contains("is-hot")) {
              box.querySelectorAll(".is-hot").forEach((n) => n.classList.remove("is-hot"));
              row.classList.add("is-hot");
              peek.style.setProperty("--ink", row.style.getPropertyValue("--ink"));
              peek.querySelector(".lkp-peek-no").textContent = `${row.querySelector(".lkp-row-no").textContent} / ${String(box.querySelectorAll("[data-lkp-row]").length).padStart(2, "0")}`;
              peek.querySelector(".lkp-peek-host").textContent = row.querySelector(".lkp-row-host").textContent;
            }
            box.classList.add("is-peek");
          });
        };
        const hide = () => { box.classList.remove("is-peek"); box.querySelectorAll(".is-hot").forEach((n) => n.classList.remove("is-hot")); };
        box.addEventListener("pointermove", show, { passive: true });
        box.addEventListener("pointerleave", hide);
        off.push(() => { cancelAnimationFrame(raf); box.removeEventListener("pointermove", show); box.removeEventListener("pointerleave", hide); });
      }
    }
    if (layout === "horizon") {
      const strip = el.querySelector("[data-lkp-strip-box]");
      const click = (e) => {
        const b = e.target.closest && e.target.closest("[data-lkp-strip]");
        if (!b || !strip) return;
        const f = strip.querySelector(".lkp-frame");
        strip.scrollBy({ left: Number(b.dataset.lkpStrip) * ((f && f.offsetWidth) || 460), behavior: still ? "auto" : "smooth" });
      };
      el.addEventListener("click", click);
      off.push(() => el.removeEventListener("click", click));
      // Filmkorn: Bewegung nur mit Maus und ohne „weniger Bewegung“
      const anim = el.querySelector(".lkp-grain animate");
      if (anim && !moving) anim.remove();
    }
    return off;
  }

  // Profilbild in das Design spiegeln (u.js lädt es in den Platz der ausgeblendeten Karte nach)
  function portrait(el, o) {
    const slots = [...el.querySelectorAll("[data-lkp-portrait]")];
    if (!slots.length) return null;
    if (o.portraitHtml) { slots.forEach((s) => { s.innerHTML = o.portraitHtml; }); return null; }
    const from = o.portraitFrom;
    if (!from) return null;
    const copy = () => {
      const media = from.querySelector("img, video");
      slots.forEach((s) => {
        s.classList.toggle("is-empty", !media);
        if (!media) { s.innerHTML = `<span class="lkp-initial" aria-hidden="true">${esc((from.textContent || "").trim().slice(0, 1))}</span>`; return; }
        const n = media.cloneNode(true);
        n.removeAttribute("id");
        n.setAttribute("alt", "");
        if (n.tagName === "VIDEO") { n.muted = true; n.loop = true; n.autoplay = !reduced(); n.playsInline = true; n.setAttribute("aria-hidden", "true"); }
        s.replaceChildren(n);
        if (n.tagName === "VIDEO" && !reduced()) n.play().catch(() => {});
      });
    };
    copy();
    const mo = new MutationObserver(copy);
    mo.observe(from, { childList: true, subtree: true });
    return () => mo.disconnect();
  }

  // ---------- Einbauen ----------
  const state = new WeakMap();
  function unmount(root) {
    if (!root) return;
    const s = state.get(root);
    if (s) { s.off.forEach((f) => { try { f(); } catch { /* weg */ } }); state.delete(root); }
    root.querySelectorAll(".lkp, [data-lkp-foot]").forEach((n) => n.remove());
    root.querySelectorAll(".pf.has-lkp").forEach((n) => n.classList.remove("has-lkp", "has-lkp--aurum", "has-lkp--atelier", "has-lkp--horizon"));
    root.classList.remove("lkp-root");
  }
  // root: [data-profile]; card: Karte wie von get_public_card; opts.still: „Ohne Bewegung“
  function mount(root, layout, card, opts) {
    unmount(root);
    const pf = root && root.querySelector(".pf.pf--links, .pf.pf--kit");
    if (!pf || !LAYOUTS.includes(layout) || !card) return null;
    const from = root.querySelector("[data-pub-avatar]");
    const hasPic = !!(card.profile && /^[0-9a-f-]{36}\/[0-9a-f-]{36}\.(jpg|gif|webp|mp4|webm)$/.test(card.profile.avatar_path || ""));
    const o = { portraitFrom: hasPic ? from : null, still: opts && opts.still };
    const d = model(card, o);
    pf.insertAdjacentHTML("afterbegin", RENDER[layout](d));
    pf.insertAdjacentHTML("beforeend", footHtml(layout, d));
    pf.classList.add("has-lkp", `has-lkp--${layout}`);
    root.classList.add("lkp-root");
    const el = pf.querySelector(".lkp");
    const off = wire(el, layout, o);
    const p = portrait(el, o);
    if (p) off.push(p);
    state.set(root, { off });
    return el;
  }
  // Vorschau im Store: el ist die Bühne; opts.mobile (Handy-Breite), opts.portraitHtml (avatar() aus avatars.js)
  function preview(el, layout, card, opts = {}) {
    if (!el || !LAYOUTS.includes(layout)) return null;
    const prev = state.get(el);
    if (prev) { prev.off.forEach((f) => { try { f(); } catch { /* weg */ } }); state.delete(el); }
    const o = { preview: true, portraitHtml: opts.portraitHtml || "", still: opts.still };
    const d = model(card || {}, o);
    const w = opts.mobile ? 390 : 1280;
    el.innerHTML = `<div class="lkp-pv${opts.mobile ? " is-mobile" : ""}" style="--pv-w:${w}px"><div class="lkp-pv-page pf has-lkp has-lkp--${layout}">${RENDER[layout](d)}${footHtml(layout, d)}</div></div>`;
    const box = el.querySelector(".lkp-pv"), page = el.querySelector(".lkp-pv-page");
    const fit = () => {
      const s = Math.min(1, (box.clientWidth || w) / w);
      page.style.transform = `scale(${s})`;
      box.style.height = `${Math.round(Math.min(page.scrollHeight * s, opts.maxHeight || 720))}px`;
    };
    fit();
    const off = wire(el.querySelector(".lkp"), layout, o);
    const p = portrait(el.querySelector(".lkp"), o);
    if (p) off.push(p);
    let ro = null;
    if ("ResizeObserver" in window) { ro = new ResizeObserver(fit); ro.observe(box); off.push(() => ro.disconnect()); }
    // Anker in der Vorschau springen nicht aus der Seite
    const stop = (e) => { if (e.target.closest && e.target.closest("a")) e.preventDefault(); };
    el.addEventListener("click", stop);
    off.push(() => el.removeEventListener("click", stop));
    state.set(el, { off });
    return box;
  }

  window.XyntalLookPages = Object.freeze({ LAYOUTS, model, mount, unmount, preview, html: (layout, card, o) => (RENDER[layout] ? RENDER[layout](model(card, o)) : "") });
})();
