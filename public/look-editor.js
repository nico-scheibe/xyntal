// Aussehen der Seite, eigene Musik und Warteliste im Profil (/profil#aussehen).
// RPCs get_my_card_look / save_my_card_look / get_my_card_waitlist / delete_my_card_waitlist_entry
// (Migrationen 20261228120000 und 20261229120000), Eimer card-audio für die Musik.
// Ohne Freischaltung lässt sich das Gestaltungspaket kaufen (App-Server, POST /billing/design-pack/checkout).
(() => {
  const box = document.querySelector("[data-look]");
  const L = window.XyntalLook;
  if (!box || !L || typeof sb === "undefined" || !sb) return;
  const t = (de) => (window.XyntalI18n ? window.XyntalI18n.t(de) : de);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const $ = (sel) => box.querySelector(sel);
  const out = $("[data-look-status]"), form = $("[data-look-form]");
  const say = (text, kind = "") => { out.textContent = text; out.className = "mk-status" + (kind ? ` is-${kind}` : ""); };
  const LABELS = { font: "Schrift", fx: "Effekt für deinen Namen", avatar: "Form des Profilbilds", cursor: "Mauszeiger" };
  const AUDIO_EXT = { "audio/mpeg": "mp3", "audio/mp3": "mp3", "audio/mp4": "m4a", "audio/x-m4a": "m4a", "audio/aac": "m4a", "audio/ogg": "ogg", "audio/webm": "webm" };
  const MAX_AUDIO = 10 * 1024 * 1024;
  let state = { look: {}, allowed: false, pack: false }, uid = "", busy = false, waitlist = null;

  function selects() {
    return Object.keys(LABELS).map((key) => `<label class="lk-field"><span>${esc(t(LABELS[key]))}</span>
      <select data-key="${key}">${L.OPTIONS[key].map(([v, label, tier]) => {
        const locked = tier === "pack" && !state.allowed;
        const current = (state.look[key] || L.OPTIONS[key][0][0]) === v;
        return `<option value="${v}"${current ? " selected" : ""}${locked ? " disabled" : ""}>${esc(t(label))}${locked ? " · " + esc(t("Paket")) : ""}</option>`;
      }).join("")}</select></label>`).join("");
  }

  function packHtml() {
    if (state.allowed) return state.pack ? `<p class="hint">${esc(t("Gestaltungspaket aktiv: alle Schriften, Effekte, Formen, Mauszeiger und eigene Musik."))}</p>` : "";
    return `<div class="lk-pack">
      <p><b>${esc(t("Gestaltungspaket"))}</b> · ${esc(t("Alle Schriften, Effekte, Formen und Mauszeiger, eigene Musik und die Premium-Designs im Baukasten. Einmal zahlen, für immer behalten."))}</p>
      <button class="btn" type="button" data-buy-pack>${esc(t("Gestaltungspaket kaufen"))}<span data-pack-price data-no-i18n></span></button>
      <form class="lk-voucher" data-voucher><input type="text" name="code" maxlength="20" autocomplete="off" spellcheck="false" placeholder="XY-XXXX-XXXX" aria-label="${esc(t("Gutschein-Code"))}"><button class="btn" type="submit">${esc(t("Gutschein einlösen"))}</button></form>
    </div>`;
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

  function render() {
    form.innerHTML = `${packHtml()}<div class="lk-grid">${selects()}</div>${musicHtml()}${waitlistHtml()}`;
    loadPrice();
  }

  // Preis des Pakets vom App-Server (still; ohne Antwort bleibt der Knopf ohne Preis)
  let price = null;
  async function loadPrice() {
    const slot = $("[data-pack-price]");
    if (!slot) return;
    if (price) { slot.textContent = ` · ${price}`; return; }
    try {
      const res = await fetch(((window.XyntalApp && window.XyntalApp.API) || (window.XYNTAL_CONFIG || {}).appApiUrl || "https://api.xyntal.de") + "/billing/design-pack");
      const json = await res.json();
      const d = json && json.data;
      if (d && d.cents) {
        price = (d.cents / 100).toLocaleString(document.documentElement.lang === "en" ? "en-GB" : "de-DE", { style: "currency", currency: d.currency || "EUR" });
        const s = $("[data-pack-price]");
        if (s) s.textContent = ` · ${price}`;
      }
    } catch { /* ohne Preis */ }
  }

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
    return look;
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
      if (uploaded && before && before !== uploaded) removeAudio(before);
      say(t("Aussehen gespeichert."), "ok");
      render();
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
      state = data; removeAudio(path); render(); say(t("Musik entfernt."), "ok");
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
    try {
      const returnTo = location.origin + location.pathname;
      // Stripe hängt nur ?checkout=… an: merken, dass der Kauf von hier kam
      try { sessionStorage.setItem("xy-pack-buy", "1"); } catch { /* egal */ }
      const r = await window.XyntalApp.api("POST", "/billing/design-pack/checkout", { returnTo }, { websiteToken: true });
      if (r && r.url) { location.href = r.url; return; }
      say(t("Stripe hat keinen Link geliefert. Versuch es gleich noch einmal."), "error");
    } catch (err) {
      say((err && err.message) || t("Das hat nicht geklappt. Versuch es gleich noch einmal."), "error");
    }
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
    const { data, error } = await sb.rpc("redeem_design_voucher", { p_code: code });
    busy = false;
    const res = error ? { ok: false } : data || {};
    if (res.ok) {
      const r = await sb.rpc("get_my_card_look");
      if (!r.error && r.data) state = r.data;
      render();
      say(t("Gutschein eingelöst – das Gestaltungspaket ist freigeschaltet ✓"), "ok");
      return;
    }
    const MSG = { invalid: "Diesen Gutschein gibt es nicht, oder er ist abgelaufen.", used: "Dieser Gutschein wurde schon eingelöst.", too_many: "Zu viele Versuche. Bitte warte eine Stunde." };
    say(t(MSG[res.error] || "Einlösen hat nicht geklappt. Versuch es gleich noch einmal."), "error");
  });

  box.addEventListener("click", async (e) => {
    const b = e.target.closest("button");
    if (!b || b.disabled) return;
    if (b.hasAttribute("data-look-save")) save();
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
      try { fromPack = sessionStorage.getItem("xy-pack-buy") === "1"; sessionStorage.removeItem("xy-pack-buy"); } catch { /* egal */ }
      if (outcome && fromPack) {
        box.scrollIntoView({ block: "start" });
        say(outcome === "success" ? t("Danke! Das Gestaltungspaket wird gleich freigeschaltet. Lade die Seite in einer Minute neu.") : t("Bezahlung abgebrochen – es wurde nichts berechnet."), outcome === "success" ? "ok" : "");
      }
    } catch { /* Funktion fehlt noch (Migration nicht eingespielt): Bereich bleibt verborgen */ }
  })();
})();
