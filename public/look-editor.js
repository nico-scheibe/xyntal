// Aussehen der Seite, eigene Musik und Warteliste im Profil (/profil#aussehen).
// RPCs get_my_card_look / save_my_card_look / get_my_card_waitlist / delete_my_card_waitlist_entry
// (Migrationen 20261228120000 und 20261229120000), Eimer card-audio für die Musik.
// Ohne Freischaltung lässt sich das Gestaltungspaket kaufen (App-Server, POST /billing/design-pack/checkout).
// window.XyntalDesignPack: Paket-Box (Kauf mit Preis, Gutschein) für alle, die das Gestaltungspaket anbieten –
// hier im Aussehen und in den Profil-Designs (design-overlay.js). Ein Kaufweg, ein Gutscheinweg.
(() => {
  if (window.XyntalDesignPack) return;
  const t = (de) => (window.XyntalI18n ? window.XyntalI18n.t(de) : de);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const TEXT = "Alle Schriften, Effekte, Formen und Mauszeiger, Aufbau, Ebenen, fertige Looks, eigene Musik, alle Profil-Designs und die Premium-Designs im Baukasten. Einmal zahlen, für immer behalten.";
  const ACTIVE = "Gestaltungspaket aktiv: alle Schriften, Effekte, Formen, Mauszeiger, Aufbau, Ebenen, fertige Looks, eigene Musik und Profil-Designs.";
  const VOUCHER_MSG = { invalid: "Diesen Gutschein gibt es nicht, oder er ist abgelaufen.", used: "Dieser Gutschein wurde schon eingelöst.", too_many: "Zu viele Versuche. Bitte warte eine Stunde." };
  const boxHtml = () => `<div class="lk-pack">
      <p><b>${esc(t("Gestaltungspaket"))}</b> · ${esc(t(TEXT))}</p>
      <button class="btn" type="button" data-buy-pack>${esc(t("Gestaltungspaket kaufen"))}<span data-pack-price data-no-i18n></span></button>
      <form class="lk-voucher" data-voucher><input type="text" name="code" maxlength="20" autocomplete="off" spellcheck="false" placeholder="XY-XXXX-XXXX" aria-label="${esc(t("Gutschein-Code"))}"><button class="btn" type="submit">${esc(t("Gutschein einlösen"))}</button></form>
    </div>`;
  // Preis des Pakets vom App-Server (still; ohne Antwort bleibt der Knopf ohne Preis)
  let price = null, asking = null;
  function loadPrice(root) {
    const fill = () => { if (price && root) root.querySelectorAll("[data-pack-price]").forEach((s) => { s.textContent = ` · ${price}`; }); };
    if (price) { fill(); return; }
    if (!asking) {
      asking = fetch(((window.XyntalApp && window.XyntalApp.API) || (window.XYNTAL_CONFIG || {}).appApiUrl || "https://api.xyntal.de") + "/billing/design-pack")
        .then((res) => res.json())
        .then((json) => {
          const d = json && json.data;
          if (d && d.cents) price = (d.cents / 100).toLocaleString(document.documentElement.lang === "en" ? "en-GB" : "de-DE", { style: "currency", currency: d.currency || "EUR" });
        })
        .catch(() => { asking = null; /* ohne Preis */ });
    }
    if (asking) asking.then(fill);
  }
  // Kauf über Stripe. flag landet in sessionStorage „xy-pack-buy“ (Stripe hängt nur ?checkout=… an): daran
  // erkennt die Seite nach der Rückkehr, wer den Kauf gestartet hat. Rückgabe: Fehlermeldung oder "" (weitergeleitet).
  async function buy(returnTo, flag) {
    if (!window.XyntalApp) return t("Das hat nicht geklappt. Versuch es gleich noch einmal.");
    try {
      // Zeitstempel daneben (der Wert selbst bleibt für die Leser gleich); ein älterer Profilseiten-Kauf-Merker fliegt raus
      try { sessionStorage.setItem("xy-pack-buy", flag || "1"); sessionStorage.setItem("xy-pack-buy-at", String(Date.now())); sessionStorage.removeItem("xy-item-buy"); } catch { /* egal */ }
      const r = await window.XyntalApp.api("POST", "/billing/design-pack/checkout", { returnTo }, { websiteToken: true });
      if (r && r.url) { location.href = r.url; return ""; }
      return t("Stripe hat keinen Link geliefert. Versuch es gleich noch einmal.");
    } catch (err) {
      return (err && err.message) || t("Das hat nicht geklappt. Versuch es gleich noch einmal.");
    }
  }
  // Gutschein (Admins erstellen ihn in der Konsole): { ok: true, already } oder { ok: false, message }
  async function redeem(code) {
    let res;
    try {
      const { data, error } = await sb.rpc("redeem_design_voucher", { p_code: code });
      res = error ? { ok: false } : data || {};
    } catch { res = { ok: false }; }
    if (res.ok) return { ok: true, already: !!res.already };
    return { ok: false, message: t(VOUCHER_MSG[res.error] || "Einlösen hat nicht geklappt. Versuch es gleich noch einmal.") };
  }
  window.XyntalDesignPack = Object.freeze({ TEXT, ACTIVE, boxHtml, loadPrice, buy, redeem });
})();

(() => {
  const box = document.querySelector("[data-look]");
  const L = window.XyntalLook, P = window.XyntalDesignPack;
  if (!box || !L || typeof sb === "undefined" || !sb) return;
  const t = (de) => (window.XyntalI18n ? window.XyntalI18n.t(de) : de);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const $ = (sel) => box.querySelector(sel);
  const out = $("[data-look-status]"), form = $("[data-look-form]");
  const say = (text, kind = "") => { out.textContent = text; out.className = "mk-status" + (kind ? ` is-${kind}` : ""); };
  const LABELS = { font: "Schrift", fx: "Effekt für deinen Namen", avatar: "Form des Profilbilds", cursor: "Mauszeiger" };
  const AUDIO_EXT = { "audio/mpeg": "mp3", "audio/mp3": "mp3", "audio/mp4": "m4a", "audio/x-m4a": "m4a", "audio/aac": "m4a", "audio/ogg": "ogg", "audio/webm": "webm" };
  const MAX_AUDIO = 10 * 1024 * 1024;
  const DESIGN_KEYS = ["deco", "frame", "plate", "effect", "bubble", "banner", "theme", "frames", "still"];
  // Aufbau der Seite und Ebene über der Seite (Datenvertrag look.layout / look.overlay). Die Stufe kommt aus
  // card-look.js (OPTIONS.layout / OPTIONS.overlay); fehlt sie dort noch, gilt die Stufe aus dieser Liste.
  const CHOICES = {
    layout: { label: "Aufbau der Seite", sub: "Gilt für Standard- und Baukasten-Seite. Auf der freien Fläche bestimmst du die Positionen selbst.", items: [
      ["standard", "Standard", "Wie bisher", "free"], ["karte", "Visitenkarte", "Kompakt, alles auf einen Blick", "pack"],
      ["portfolio", "Portfolio", "Deine Arbeiten im Mittelpunkt", "pack"], ["magazin", "Magazin", "Große Überschrift, Text wie ein Artikel", "pack"],
      ["buehne", "Bühne", "Großes Banner, Name mittig", "pack"],
    ] },
    overlay: { label: "Ebene über der Seite", sub: "Liegt dezent über deiner ganzen Seite. Name, Kontakt und Knöpfe bleiben immer frei. Höchstens eine.", items: [
      ["none", "Ohne", "Keine Ebene", "free"], ["snow", "Schneefall", "", "pack"], ["stardust", "Sternenstaub", "", "pack"],
      ["grain", "Filmkorn", "", "pack"], ["rain", "Regen", "", "pack"], ["fireflies", "Glühwürmchen", "", "pack"], ["scanlines", "Scanlines", "", "pack"],
    ] },
  };
  // Fertige Looks: setzen Aufbau, Ebene, Schrift, Effekt, Profilbild und die Design-Plätze eines Pakets
  const LOOK_SLOTS = ["theme", "frame", "effect", "deco", "banner"];
  const packParts = (id, deco) => ({ theme: `theme.${id}`, frame: `code.rahmen.${id}`, effect: `code.effekt.${id}`, deco: `code.deko.${deco || id}`, banner: `code.banner.${id}` });
  const LOOKS = [
    { id: "nordlicht", name: "Nordlicht-Abend", sub: "Polarlicht, Sternenstaub, schimmernder Name",
      set: { layout: "standard", overlay: "stardust", font: "sans", fx: "shimmer", avatar: "circle" }, design: packParts("nordlicht", "orbit") },
    { id: "klar", name: "Klar & seriös", sub: "Schiefer, Visitenkarte, ruhige Schrift",
      set: { layout: "karte", overlay: "none", font: "rounded", fx: "none", avatar: "circle" }, design: packParts("schiefer") },
    { id: "neon", name: "Neon-Nacht", sub: "Neon, Scanlines, leuchtender Name",
      set: { layout: "standard", overlay: "scanlines", font: "mono", fx: "glow", avatar: "square" }, design: packParts("neon-city", "cyber-halo") },
  ];
  const SELECT_KEYS = ["font", "fx", "avatar"];
  const tierOf = (key, v, fallback) => { const hit = ((L.OPTIONS || {})[key] || []).find((o) => o[0] === v); return hit ? hit[2] : fallback; };
  const def = (key) => (CHOICES[key] ? CHOICES[key].items[0][0] : L.OPTIONS[key][0][0]);
  let state = { look: {}, allowed: false, pack: false }, uid = "", busy = false, waitlist = null;
  // Entwurf im Formular: Aufbau, Ebene und (nach einem Look) die Design-Plätze; undo = Stand vor dem letzten Look
  let draft = { layout: "standard", overlay: "none", design: null }, undo = null;

  function selects() {
    return Object.keys(LABELS).map((key) => `<label class="lk-field"><span>${esc(t(LABELS[key]))}</span>
      <select data-key="${key}">${L.OPTIONS[key].map(([v, label, tier]) => {
        const locked = tier === "pack" && !state.allowed;
        const current = (state.look[key] || L.OPTIONS[key][0][0]) === v;
        return `<option value="${v}"${current ? " selected" : ""}${locked ? " disabled" : ""}>${esc(t(label))}${locked ? " · " + esc(t("Paket")) : ""}</option>`;
      }).join("")}</select></label>`).join("");
  }

  function packHtml() {
    if (state.allowed) return state.pack ? `<p class="hint">${esc(t(P.ACTIVE))}</p>` : "";
    return P.boxHtml();
  }

  function musicHtml() {
    const m = state.look;
    if (!state.allowed) return "";
    return `<fieldset class="lk-set"><legend>${esc(t("Eigene Musik"))}</legend>
      ${m.music ? `<p class="lk-now"><span data-no-i18n>♪ ${esc(m.music_title || t("Musik"))}</span> <button type="button" class="text-link" data-music-remove>${esc(t("Entfernen"))}</button></p>` : ""}
      <label class="lk-field"><span>${esc(t("Titel"))}</span><input type="text" maxlength="60" data-music-title value="${esc(m.music_title || "")}" placeholder="${esc(t("z. B. Mein erster Track"))}"></label>
      <label class="lk-field"><span>${esc(t("Datei (MP3, M4A, OGG oder WebM, bis 10 MB)"))}</span><input type="file" accept="audio/mpeg,audio/mp4,audio/x-m4a,audio/aac,audio/ogg,audio/webm,.mp3,.m4a,.ogg,.webm" data-music-file></label>
      <label class="lk-own"><input type="checkbox" data-music-own${m.music ? " checked" : ""}> <span>${esc(t("Ich bestätige: Das ist meine eigene Musik oder ich habe alle Rechte daran. Fremde Musik ist nicht erlaubt und kann zur Sperre des Kontos führen."))}</span></label>
      <p class="hint">${esc(t("Besucher hören die Musik nur, wenn sie auf Abspielen tippen."))}</p>
    </fieldset>`;
  }

  function waitlistHtml() {
    const m = state.look, w = waitlist;
    const rows = w && w.entries.length ? `<ol class="lk-wl-list">${w.entries.map((e) => `<li><span data-no-i18n>${esc(e.email)}</span><small data-no-i18n>${esc(new Date(e.confirmed_at).toLocaleDateString(document.documentElement.lang === "en" ? "en-GB" : "de-DE"))}</small><button type="button" class="le-btn le-btn-del" data-wl-del="${esc(e.id)}" title="${esc(t("Löschen"))}" aria-label="${esc(t("Löschen"))}: ${esc(e.email)}">×</button></li>`).join("")}</ol>` : "";
    return `<fieldset class="lk-set"><legend>${esc(t("Warteliste"))}</legend>
      <label class="lk-own"><input type="checkbox" data-wl-on${m.wl ? " checked" : ""}> <span>${esc(t("Auf meiner Seite ein Formular für die Warteliste zeigen"))}</span></label>
      <label class="lk-field"><span>${esc(t("Dein Satz dazu"))}</span><input type="text" maxlength="80" data-wl-text value="${esc(m.wl_text || "")}" placeholder="${esc(t("z. B. Meine App startet im März. Sei als Erste:r dabei."))}"></label>
      <p class="hint">${esc(t("Besucher bestätigen ihre Adresse per E-Mail. Du siehst hier nur bestätigte Einträge."))}</p>
      ${w ? `<p class="hint" data-no-i18n>${esc(t("{n} bestätigt, {p} offen, Grenze {max}").replace("{n}", w.entries.length).replace("{p}", w.pending).replace("{max}", Number(w.limit).toLocaleString()))}</p>` : ""}
      ${rows}
      ${w && w.entries.length ? `<button type="button" class="btn btn-ghost" data-wl-csv>${esc(t("Als CSV herunterladen"))}</button>` : ""}
    </fieldset>`;
  }

  // Gespeicherter Stand passt genau zu einem Look?
  function activeLook() {
    const lk = state.look || {};
    const hit = LOOKS.find((l) => Object.keys(l.set).every((k) => (lk[k] || def(k)) === l.set[k]) && LOOK_SLOTS.every((k) => lk[k] === l.design[k]));
    return hit ? hit.id : "";
  }
  const lockHtml = () => `<span class="lk-tile-state is-lock"><span class="lk-lock-text">${esc(t("Im Gestaltungspaket"))}</span></span>`;

  function looksHtml() {
    const active = activeLook(), locked = !state.allowed;
    return `<fieldset class="lk-set"><legend>${esc(t("Fertige Looks"))}</legend>
      <div class="lk-tiles lk-tiles--looks">${LOOKS.map((l) => `<button type="button" class="lk-tile lk-look${locked ? " is-locked" : ""}" data-look-pick="${l.id}" aria-label="${esc(t("Look {name} übernehmen").replace("{name}", t(l.name)))}"${locked ? ' aria-disabled="true"' : ""}>
        <span class="lk-art lk-art--look lk-art--look-${l.id}" aria-hidden="true"><i class="lk-a-bn"></i><i class="lk-a-ov"></i><i class="lk-a-av"></i><i class="lk-a-nm"></i><i class="lk-a-ln"></i></span>
        <span class="lk-tile-text"><b>${esc(t(l.name))}</b><small>${esc(t(l.sub))}</small></span>
        ${locked ? lockHtml() : active === l.id ? `<span class="lk-tile-state is-on">${esc(t("✓ Aktiv"))}</span>` : ""}
      </button>`).join("")}</div>
    </fieldset>`;
  }

  function choiceHtml(key) {
    const c = CHOICES[key], cur = c.items.some((i) => i[0] === draft[key]) ? draft[key] : def(key);
    const still = key === "overlay" && state.look.still === true
      ? `<p class="hint">${esc(t("Ohne Bewegung ist an – Ebenen erscheinen als ruhiges Standbild."))}</p>` : "";
    return `<fieldset class="lk-set"><legend id="lk-${key}-head">${esc(t(c.label))}</legend>
      <p class="hint" id="lk-${key}-sub">${esc(t(c.sub))}</p>${still}
      <div class="lk-tiles${c.items.length > 5 ? " lk-tiles--7" : ""}" role="radiogroup" aria-labelledby="lk-${key}-head" aria-describedby="lk-${key}-sub" data-look-group="${key}">${c.items.map(([v, name, sub, tier]) => {
        const locked = tierOf(key, v, tier) === "pack" && !state.allowed, on = v === cur;
        return `<button type="button" class="lk-tile${locked ? " is-locked" : ""}" role="radio" aria-checked="${on}" tabindex="${on ? 0 : -1}" data-look-choice="${v}"${locked ? ' aria-disabled="true"' : ""}>
          <span class="lk-art lk-art--${key} lk-art--${key}-${v}" aria-hidden="true"></span>
          <span class="lk-tile-text"><b>${esc(t(name))}</b>${sub ? `<small>${esc(t(sub))}</small>` : ""}</span>
          ${locked ? lockHtml() : ""}
        </button>`;
      }).join("")}</div>
    </fieldset>`;
  }

  function render() {
    draft = { layout: state.look.layout || def("layout"), overlay: state.look.overlay || def("overlay"), design: null };
    undo = null;
    form.innerHTML = `${packHtml()}${looksHtml()}${choiceHtml("layout")}${choiceHtml("overlay")}<div class="lk-grid">${selects()}</div>${musicHtml()}${waitlistHtml()}`;
    loadPrice();
  }

  // Auswahl in Aufbau und Ebene an den Entwurf angleichen (aria-checked, roving tabindex)
  function syncChoices() {
    box.querySelectorAll("[data-look-group]").forEach((g) => {
      const key = g.dataset.lookGroup;
      const radios = [...g.querySelectorAll("[role=radio]")];
      const cur = radios.find((r) => r.dataset.lookChoice === draft[key]) || radios[0];
      radios.forEach((r) => { r.setAttribute("aria-checked", String(r === cur)); r.tabIndex = r === cur ? 0 : -1; });
    });
  }
  function focusBuy() {
    const b = $("[data-buy-pack]");
    if (b) { b.scrollIntoView({ block: "center" }); b.focus({ preventScroll: true }); }
  }
  const PACK_PARTS_MSG = "Aufbau und Ebenen gehören zum Gestaltungspaket. Kauf es oder löse einen Gutschein ein.";
  // Wahl in Aufbau oder Ebene; gesperrt (ohne Paket): nur die Paket-Meldung, per Klick auch zum Kauf-Knopf
  function choose(radio, fromKeys) {
    if (radio.getAttribute("aria-disabled") === "true") {
      say(t(PACK_PARTS_MSG), "error");
      if (!fromKeys) focusBuy();
      return;
    }
    draft[radio.closest("[data-look-group]").dataset.lookGroup] = radio.dataset.lookChoice;
    syncChoices();
  }
  const selectValues = () => Object.fromEntries(SELECT_KEYS.map((k) => [k, ($(`select[data-key="${k}"]`) || {}).value]));
  function setSelects(values) {
    for (const k of SELECT_KEYS) { const s = $(`select[data-key="${k}"]`); if (s && values[k] !== undefined) s.value = values[k]; }
  }
  function pickLook(id) {
    const l = LOOKS.find((x) => x.id === id);
    if (!l) return;
    if (!state.allowed) { say(t("Looks gehören zum Gestaltungspaket. Kauf es oder löse einen Gutschein ein."), "error"); focusBuy(); return; }
    undo = { selects: selectValues(), draft: { ...draft, design: draft.design && { ...draft.design } } };
    setSelects(l.set);
    draft = { layout: l.set.layout, overlay: l.set.overlay, design: { ...l.design } };
    syncChoices();
    out.className = "mk-status is-ok";
    out.innerHTML = `${esc(t("Look „{name}“ übernommen. Deine Rahmen und Dekos werden dabei ersetzt. Noch nicht gespeichert.").replace("{name}", t(l.name)))} <button type="button" class="text-link" data-look-undo>${esc(t("Rückgängig"))}</button>`;
  }
  function undoLook() {
    if (!undo) return;
    setSelects(undo.selects);
    draft = undo.draft; undo = null;
    syncChoices();
    say(t("Rückgängig gemacht."), "ok");
  }

  const loadPrice = () => P.loadPrice(box);

  function collect() {
    const look = {};
    box.querySelectorAll("select[data-key]").forEach((s) => { look[s.dataset.key] = s.value; });
    const own = $("[data-music-own]"), title = $("[data-music-title]");
    if (state.look.music) {
      look.music = state.look.music;
      look.music_own = own ? own.checked : true;
      look.music_title = title ? title.value.trim() : state.look.music_title || "";
    }
    const wl = $("[data-wl-on]"), wlText = $("[data-wl-text]");
    if (wl && wl.checked) { look.wl = true; look.wl_text = wlText ? wlText.value.trim() : ""; }
    look.layout = draft.layout || def("layout");
    look.overlay = draft.overlay || def("overlay");
    // Profil-Designs (design-overlay.js) unverändert mitschicken; nach einem fertigen Look dessen Design-Plätze
    for (const k of DESIGN_KEYS) {
      const v = draft.design && k in draft.design ? draft.design[k] : state.look[k];
      if (v !== undefined) look[k] = v;
    }
    return look;
  }

  // Hat der Server übernommen, was gesendet wurde? Auswahlfelder (Standard = erste Option), Musik und Designs
  function kept(sent, got) {
    const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
    for (const key of Object.keys(LABELS)) {
      const def = L.OPTIONS[key][0][0];
      if ((sent[key] || def) !== (got[key] || def)) return false;
    }
    for (const key of Object.keys(CHOICES)) if ((sent[key] || CHOICES[key].items[0][0]) !== (got[key] || CHOICES[key].items[0][0])) return false;
    if ((sent.music || "") !== (got.music || "")) return false;
    for (const k of DESIGN_KEYS) {
      if (k !== "frames") { if (!same(sent[k], got[k])) return false; continue; }
      const a = sent.frames || {}, b = got.frames || {};
      if (Object.keys({ ...a, ...b }).some((x) => !same(a[x], b[x]))) return false;
    }
    return true;
  }

  async function uploadMusic(file) {
    const ext = AUDIO_EXT[file.type] || (file.name.match(/\.(mp3|m4a|ogg|webm)$/i) || [])[1];
    if (!ext) throw new Error(t("Bitte wähle eine MP3-, M4A-, OGG- oder WebM-Datei."));
    if (file.size > MAX_AUDIO) throw new Error(t("Die Datei ist größer als 10 MB."));
    const path = `${uid}/${crypto.randomUUID()}.${ext.toLowerCase()}`;
    const { error } = await sb.storage.from("card-audio").upload(path, file, { contentType: file.type || "audio/mpeg", upsert: false });
    if (error) throw new Error(t("Die Musik konnte nicht hochgeladen werden. Höchstens 5 Dateien, je bis 10 MB."));
    return path;
  }
  async function removeAudio(path) {
    if (path) await sb.storage.from("card-audio").remove([path]).catch(() => {});
  }

  async function save() {
    if (busy) return;
    const look = collect();
    const file = $("[data-music-file]") && $("[data-music-file]").files[0];
    const own = $("[data-music-own]");
    if ((file || look.music) && !(own && own.checked)) { say(t("Bitte bestätige, dass die Musik deine eigene ist."), "error"); own && own.focus(); return; }
    busy = true; say(t("Wird gespeichert …"));
    const before = state.look.music || "";
    let uploaded = "";
    try {
      if (file) {
        uploaded = await uploadMusic(file);
        look.music = uploaded; look.music_own = true;
        look.music_title = look.music_title || ($("[data-music-title]") || {}).value || file.name.replace(/\.[^.]+$/, "").slice(0, 60);
      }
      const { data, error } = await sb.rpc("save_my_card_look", { p_look: look });
      if (error) throw error;
      state = data;
      announce();
      if (uploaded && before && before !== uploaded) removeAudio(before);
      render();
      // Erfolg nur, wenn das Gewünschte gespeichert ist; ohne Paket lässt der Server Paket-Teile weg
      if (!kept(look, data.look || {})) {
        say(data.allowed ? t("Das Aussehen konnte nicht gespeichert werden. Bitte versuche es erneut.")
          : t("Gespeichert – außer den Designs aus dem Gestaltungspaket. Die brauchen das Paket: Kauf es oder löse einen Gutschein ein."), "error");
        const buy = !data.allowed && $("[data-buy-pack]");
        if (buy) { buy.scrollIntoView({ block: "center" }); buy.focus({ preventScroll: true }); }
        return;
      }
      say(t("Aussehen gespeichert."), "ok");
    } catch (err) {
      if (uploaded) removeAudio(uploaded);
      const msg = String((err && err.message) || "");
      say(msg.includes("XYNTAL_LOOK:no_card") ? t("Leg zuerst deine Xyntal-Karte mit Wunsch-Link an.")
        : err instanceof Error && !err.code && msg ? msg : t("Das Aussehen konnte nicht gespeichert werden. Bitte versuche es erneut."), "error");
    } finally { busy = false; }
  }

  async function removeMusic() {
    const path = state.look.music;
    const look = { ...collect() };
    delete look.music; delete look.music_own; delete look.music_title;
    busy = true;
    try {
      const { data, error } = await sb.rpc("save_my_card_look", { p_look: look });
      if (error) throw error;
      state = data; announce(); removeAudio(path); render(); say(t("Musik entfernt."), "ok");
    } catch { say(t("Das hat nicht geklappt. Versuch es gleich noch einmal."), "error"); }
    finally { busy = false; }
  }

  async function loadWaitlist() {
    try {
      const { data, error } = await sb.rpc("get_my_card_waitlist");
      if (!error && data) waitlist = data;
    } catch { /* ohne Liste */ }
  }

  function csv() {
    const rows = [["email", "confirmed_at"], ...waitlist.entries.map((e) => [e.email, e.confirmed_at])];
    const text = rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\r\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([text], { type: "text/csv;charset=utf-8" }));
    a.download = "warteliste.csv";
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  async function buyPack(button) {
    if (!window.XyntalApp) return;
    button.disabled = true; button.textContent = t("Weiter zu Stripe …");
    const err = await P.buy(location.origin + location.pathname, "1");
    if (!err) return;
    say(err, "error");
    button.disabled = false; render();
  }

  // Gutschein (Admins erstellen ihn in der Konsole): schaltet das Gestaltungspaket frei
  box.addEventListener("submit", async (e) => {
    const f = e.target.closest("[data-voucher]");
    if (!f) return;
    e.preventDefault();
    const code = f.code.value.trim();
    if (!code || busy) return;
    busy = true;
    const res = await P.redeem(code);
    busy = false;
    if (res.ok) {
      const r = await sb.rpc("get_my_card_look");
      if (!r.error && r.data) state = r.data;
      render();
      say(t("Gutschein eingelöst – das Gestaltungspaket ist freigeschaltet ✓"), "ok");
      announce();
      return;
    }
    say(res.message, "error");
  });

  box.addEventListener("click", async (e) => {
    const b = e.target.closest("button");
    if (!b || b.disabled) return;
    if (b.hasAttribute("data-look-save")) save();
    else if (b.dataset.lookPick) pickLook(b.dataset.lookPick);
    else if (b.dataset.lookChoice) choose(b);
    else if (b.hasAttribute("data-look-undo")) undoLook();
    else if (b.hasAttribute("data-music-remove")) removeMusic();
    else if (b.hasAttribute("data-buy-pack")) buyPack(b);
    else if (b.hasAttribute("data-wl-csv")) csv();
    else if (b.dataset.wlDel) {
      if (!confirm(t("Diesen Eintrag von der Warteliste löschen?"))) return;
      const { error } = await sb.rpc("delete_my_card_waitlist_entry", { p_id: Number(b.dataset.wlDel) });
      if (error) { say(t("Das hat nicht geklappt. Versuch es gleich noch einmal."), "error"); return; }
      await loadWaitlist(); render();
    }
  });

  // Aufbau und Ebene: Pfeiltasten wandern und wählen (radiogroup), Pos1/Ende springen an den Rand
  box.addEventListener("keydown", (e) => {
    const r = e.target.closest && e.target.closest("[data-look-group] [role=radio]");
    if (!r) return;
    const radios = [...r.closest("[data-look-group]").querySelectorAll("[role=radio]")];
    const i = radios.indexOf(r), n = radios.length;
    const next = { ArrowRight: i + 1, ArrowDown: i + 1, ArrowLeft: i - 1, ArrowUp: i - 1, Home: 0, End: n - 1 }[e.key];
    if (next === undefined) return;
    e.preventDefault();
    const to = radios[(next + n) % n];
    radios.forEach((x) => { x.tabIndex = x === to ? 0 : -1; });
    to.focus();
    choose(to, true);
  });

  // Gespeichert oder freigeschaltet: die Profil-Designs (design-overlay.js) übernehmen den Stand
  const announce = () => document.dispatchEvent(new CustomEvent("xyntal:look-saved", { detail: { source: "look", state } }));
  // Die Profil-Designs haben gespeichert oder freigeschaltet: Stand übernehmen, damit „Aussehen speichern“
  // die neuen Designs mitschickt. Ändert sich die Freischaltung, Formular neu zeichnen (sonst bleiben Eingaben).
  document.addEventListener("xyntal:look-saved", (e) => {
    const next = e.detail && e.detail.state;
    if (!next || e.detail.source === "look" || box.hidden) return;
    const unlocked = next.allowed !== state.allowed || next.pack !== state.pack;
    state = next;
    if (unlocked) render();
  });

  (async () => {
    const { data: { session } } = await sb.auth.getSession();
    if (!session) return;
    uid = session.user.id;
    try {
      const [{ data, error }] = await Promise.all([sb.rpc("get_my_card_look"), loadWaitlist()]);
      if (error) throw error;
      state = data;
      box.hidden = false;
      render();
      const outcome = new URLSearchParams(location.search).get("checkout");
      let fromPack = false;
      // Nur den eigenen Kauf (Wert „1“) auswerten; Käufe aus den Profil-Designs („designs“) wertet design-overlay.js aus
      try { fromPack = sessionStorage.getItem("xy-pack-buy") === "1"; if (fromPack) sessionStorage.removeItem("xy-pack-buy"); } catch { /* egal */ }
      if (outcome && fromPack) {
        box.scrollIntoView({ block: "start" });
        say(outcome === "success" ? t("Danke! Das Gestaltungspaket wird gleich freigeschaltet. Lade die Seite in einer Minute neu.") : t("Bezahlung abgebrochen – es wurde nichts berechnet."), outcome === "success" ? "ok" : "");
      }
    } catch { /* Funktion fehlt noch (Migration nicht eingespielt): Bereich bleibt verborgen */ }
  })();
})();
