// /admin – Termine: Erstgespräche, die Firmen auf xyntal.com/dienstleistungen buchen.
// Routen /me/booking/… des App-Servers (nur Staff-Inhaber und -Admins).
(() => {
  const X = window.XyntalApp, P = window.XyntalAdminPlatform;
  const panel = document.querySelector('[data-panel="termine"]');
  if (!X || !P || !panel) return;
  const { esc } = X;
  const SITE = /xyntal\.(com|de)$/.test(location.hostname) ? "https://xyntal.com" : "";
  const DAYS = ["Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag", "Sonntag"];
  const S = { settings: null, types: [], blocked: [], bookings: [], editWeek: false };

  const hhmm = (m) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
  const minOf = (v) => { const m = /^(\d{1,2}):(\d{2})$/.exec(v || ""); return m ? Number(m[1]) * 60 + Number(m[2]) : null; };
  const fmt = (iso, opts) => new Date(iso).toLocaleString("de-DE", { timeZone: S.settings.timeZone, ...opts });
  const dateLabel = (d) => new Date(`${d}T12:00:00Z`).toLocaleDateString("de-DE", { weekday: "short", day: "numeric", month: "long", timeZone: "UTC" });
  const today = () => new Date().toLocaleDateString("sv-SE", { timeZone: S.settings ? S.settings.timeZone : undefined });
  const pill = (text, tone) => `<span class="xa-pill xa-pill-${tone}">${esc(text)}</span>`;

  function say(text, ok = true) {
    const line = panel.querySelector("[data-xt-msg]");
    if (line) { line.classList.toggle("is-error", !ok); line.textContent = text; }
  }
  async function run(fn, done) {
    try { await fn(); await load(); if (done) say(done); }
    catch (err) { say(P.reason(err), false); }
  }
  const putSettings = (body, done) => run(() => P.api("PUT", "/me/booking/settings", body), done);

  async function load() {
    try {
      const [admin, list] = await Promise.all([P.api("GET", "/me/booking/admin"), P.api("GET", `/me/booking/bookings?from=${today()}`)]);
      S.settings = admin.settings; S.types = admin.types || []; S.blocked = admin.blockedDays || [];
      S.bookings = (list.bookings || []).filter((b) => b.status === "pending" || b.status === "confirmed");
      draw();
    } catch (err) {
      panel.innerHTML = `<div class="panel-heading"><div><h2>Termine</h2></div></div><p class="xa-empty">${esc(err && err.status === 403 ? "Termine gibt es nur für Staff-Inhaber und -Admins." : P.reason(err))}</p>`;
    }
  }

  function draw() {
    const s = S.settings;
    const pending = S.bookings.filter((b) => b.status === "pending").length;
    const week = new Date(Date.now() + 7 * 864e5).toISOString();
    const next = S.bookings[0];
    const live = s.enabled && S.types.some((t) => t.active && t.publicLink);
    panel.innerHTML = `
      <div class="panel-heading"><div><h2>Termine</h2>
        <p class="hint">Firmen buchen auf xyntal.com/dienstleistungen ein Gespräch mit dir. Gebuchte Termine landen auch in deinem Xyntal-Kalender.</p></div>
        <div class="row-actions">
          <span class="xt-state">${live ? pill("Buchbar", "ok") : pill(s.enabled ? "Keine öffentliche Terminart" : "Aus", "warn")}</span>
          <button class="xa-switch" role="switch" aria-checked="${s.enabled}" aria-label="Buchung an oder aus" data-act="toggle"><i></i></button>
          <a class="admin-link" href="${SITE}/dienstleistungen#termin" target="_blank" rel="noopener">Ansehen ↗</a>
        </div></div>
      <p class="admin-message" data-xt-msg role="status"></p>
      <div class="xa-stats">
        <article class="xa-stat"><b>${next ? esc(`${fmt(next.start, { day: "2-digit", month: "2-digit" })} ${fmt(next.start, { hour: "2-digit", minute: "2-digit" })}`) : "–"}</b><span>Nächster Termin</span></article>
        <article class="xa-stat"><b>${pending}</b><span>Wartet auf dich</span></article>
        <article class="xa-stat"><b>${S.bookings.filter((b) => b.start < week).length}</b><span>Nächste 7 Tage</span></article>
        <article class="xa-stat"><b>${s.bookableUntil ? esc(dateLabel(s.bookableUntil).replace(/^\S+ /, "")) : "offen"}</b><span>Buchbar bis</span></article>
      </div>
      <div class="xt-grid">
        <section class="xa-card"><div class="xa-card-head"><h3>Anstehende Termine</h3></div>${bookingsHtml()}</section>
        <div class="xt-side">
          <section class="xa-card"><div class="xa-card-head"><h3>Wann du Zeit hast</h3>
            <button data-act="week">${S.editWeek ? "Abbrechen" : "Ändern"}</button></div>${S.editWeek ? weekForm() : weekView()}</section>
          <section class="xa-card"><div class="xa-card-head"><h3>Terminarten</h3><button data-act="type-new">Neu</button></div>${typesHtml()}</section>
          <section class="xa-card"><div class="xa-card-head"><h3>Regeln</h3><button data-act="rules">Ändern</button></div>${rulesHtml()}</section>
          <section class="xa-card"><div class="xa-card-head"><h3>Freie Tage</h3><button data-act="day-add">Hinzufügen</button></div>${blockedHtml()}</section>
        </div>
      </div>`;
  }

  function bookingsHtml() {
    if (!S.bookings.length) return `<p class="xa-empty">Noch keine Buchungen.</p>`;
    let last = "";
    return S.bookings.map((b) => {
      const day = fmt(b.start, { year: "numeric", month: "2-digit", day: "2-digit" });
      const headline = day === last ? "" : `<h4 class="xt-day">${esc(fmt(b.start, { weekday: "long", day: "numeric", month: "long" }))}</h4>`;
      last = day;
      const who = b.guest ? b.guest.name : (b.member && b.member.name) || "";
      const mail = b.guest && b.guest.email;
      const answers = Object.values(b.answers || {}).filter((v) => typeof v === "string" && v);
      const actions = b.status === "pending"
        ? `<button data-act="confirm" data-id="${esc(b.id)}">Bestätigen</button><button class="admin-danger" data-act="decline" data-id="${esc(b.id)}">Ablehnen</button>`
        : b.canCancel ? `<button class="admin-danger" data-act="cancel" data-id="${esc(b.id)}">Absagen</button>` : "";
      return `${headline}<article class="xt-booking">
        <div class="xt-time"><b>${esc(fmt(b.start, { hour: "2-digit", minute: "2-digit" }))}</b><small>${esc(fmt(b.end, { hour: "2-digit", minute: "2-digit" }))}</small></div>
        <div class="xt-info"><b>${esc(who)}</b> ${b.status === "pending" ? pill("Wartet auf dich", "warn") : pill("Bestätigt", "ok")}
          <small>${esc((b.type && b.type.title) || "")}${b.meetingUrl ? ` · <a class="text-link" href="${esc(b.meetingUrl)}" target="_blank" rel="noopener">Call-Link</a>` : ""}${mail ? ` · <a class="text-link" href="mailto:${esc(mail)}">${esc(mail)}</a>` : ""}${b.phone ? ` · ${esc(b.phone)}` : ""}</small>
          ${answers.length || b.note ? `<p>${esc([...answers, b.note].filter(Boolean).join(" · "))}</p>` : ""}</div>
        <div class="row-actions">${actions}</div></article>`;
    }).join("");
  }

  function weekView() {
    const s = S.settings;
    return `<div class="xt-week">${DAYS.map((name, i) => {
      const w = s.weekly.filter((x) => x.weekday === i + 1);
      return `<div class="xt-wday"><span>${name.slice(0, 2)}</span><div class="xt-track">${w.map((x) => `<i style="left:${x.startMin / 14.4}%;width:${(x.endMin - x.startMin) / 14.4}%"></i>`).join("")}</div>
        <small>${w.length ? w.map((x) => `${hhmm(x.startMin)}–${hhmm(x.endMin)}`).join(", ") : "frei"}</small></div>`;
    }).join("")}</div><p class="hint">Zeitzone ${esc(s.timeZone.replace(/_/g, " "))}. Belegte Zeiten aus deinem Kalender bleiben frei.</p>`;
  }

  function weekForm() {
    return `<form class="xa-inline xt-weekform" data-form="week">${DAYS.map((name, i) => {
      const w = S.settings.weekly.find((x) => x.weekday === i + 1);
      return `<div class="xt-wrow"><label class="xa-check"><input type="checkbox" name="on${i + 1}" ${w ? "checked" : ""}> ${name}</label>
        <input type="time" step="900" name="from${i + 1}" value="${hhmm(w ? w.startMin : 600)}" aria-label="${name} von">
        <input type="time" step="900" name="to${i + 1}" value="${hhmm(w ? Math.min(w.endMin, 1439) : 1320)}" aria-label="${name} bis"></div>`;
    }).join("")}<button>Zeiten speichern</button></form>`;
  }

  function typesHtml() {
    const shown = S.types.filter((t) => t.active);
    if (!shown.length) return `<p class="xa-empty">Noch keine Terminart. Ohne sie bleibt der Kalender auf der Website verborgen.</p>`;
    return `<ul class="xa-list">${shown.map((t) => `<li><div><b>${esc(t.title)}</b>
      <small>${t.durationMin} Min. · ${t.mode === "onsite" ? "vor Ort" : "online"} · ${t.requiresApproval ? "du bestätigst" : "sofort bestätigt"}</small></div>
      <div class="row-actions">${t.publicLink ? pill("Öffentlich", "ok") : pill("Versteckt", "warn")}<button data-act="type-edit" data-id="${esc(t.id)}">Bearbeiten</button></div></li>`).join("")}</ul>`;
  }

  function rulesHtml() {
    const s = S.settings;
    const rows = [["Pause zwischen Terminen", `${s.bufferMin} Min.`], ["Frühestens buchbar in", `${s.leadHours} Std.`], ["Höchstens pro Tag", s.maxPerDay],
      ["Im Voraus buchbar", `${s.horizonDays} Tage`], ["Buchbar bis", s.bookableUntil ? dateLabel(s.bookableUntil) : "ohne Ende"], ["Absagen bis", `${s.cancelHours} Std. vorher`]];
    return `<dl class="xt-rules">${rows.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(String(v))}</dd>`).join("")}</dl>`;
  }

  function blockedHtml() {
    if (!S.blocked.length) return `<p class="hint">Keine. An freien Tagen kann niemand buchen.</p>`;
    return `<div class="xt-chips">${S.blocked.map((d) => `<span class="xa-pill">${esc(dateLabel(d))} <button class="xt-x" data-act="day-del" data-id="${esc(d)}" aria-label="${esc(dateLabel(d))} entfernen">×</button></span>`).join("")}</div>`;
  }

  async function editType(t) {
    const a = await P.ask({
      title: t ? "Terminart bearbeiten" : "Neue Terminart", confirm: "Speichern",
      fields: [
        { name: "title", label: "Titel", value: t ? t.title : "Erstgespräch", required: true, max: 80 },
        { name: "description", label: "Beschreibung", value: t ? t.description || "" : "", max: 1000 },
        { name: "durationMin", label: "Dauer", type: "select", value: String(t ? t.durationMin : 30), options: [15, 30, 45, 60, 90].map((d) => [String(d), `${d} Minuten`]) },
        { name: "mode", label: "Art", type: "select", value: t ? t.mode : "online", options: [["online", "Online (Videocall)"], ["onsite", "Vor Ort"]] },
        { name: "meetingUrl", label: "Fester Link zum Videocall (leer = eigenes Zoom-Meeting pro Termin)", type: "url", value: t ? t.meetingUrl || "" : "", placeholder: "https://meet.google.com/…" },
        { name: "location", label: "Ort (bei vor Ort)", value: t ? t.location || "" : "", max: 200 },
        { name: "approve", label: "Bestätigung", type: "select", value: t && t.requiresApproval ? "1" : "0", options: [["0", "Sofort bestätigt"], ["1", "Ich bestätige jede Buchung selbst"]] },
        { name: "publicLink", label: "Sichtbar", type: "select", value: !t || t.publicLink ? "1" : "0", options: [["1", "Auf der Website buchbar"], ["0", "Versteckt"]] },
      ],
    });
    if (!a) return;
    const body = { title: a.title, description: a.description || null, durationMin: Number(a.durationMin), mode: a.mode, meetingUrl: a.meetingUrl || null,
      location: a.location || null, requiresApproval: a.approve === "1", publicLink: a.publicLink === "1" };
    run(() => (t ? P.api("PATCH", `/booking-types/${encodeURIComponent(t.id)}`, body) : P.api("POST", "/me/booking/types", body)), "Terminart gespeichert.");
  }

  async function editRules() {
    const s = S.settings;
    const n = (name, label, value) => ({ name, label, type: "number", value: String(value) });
    const a = await P.ask({
      title: "Regeln", confirm: "Speichern",
      fields: [n("bufferMin", "Pause zwischen Terminen (Minuten, 0–120)", s.bufferMin), n("leadHours", "Frühestens buchbar in (Stunden, 0–168)", s.leadHours),
        n("maxPerDay", "Höchstens pro Tag (1–20)", s.maxPerDay), n("horizonDays", "Im Voraus buchbar (Tage, 1–90)", s.horizonDays),
        { name: "bookableUntil", label: "Buchbar bis (leer = ohne Ende)", type: "date", value: s.bookableUntil || "" },
        n("cancelHours", "Absagen bis (Stunden vorher, 0–168)", s.cancelHours), { name: "timeZone", label: "Zeitzone", value: s.timeZone }],
    });
    if (!a) return;
    const body = { timeZone: a.timeZone, bookableUntil: a.bookableUntil || null };
    for (const k of ["bufferMin", "leadHours", "maxPerDay", "horizonDays", "cancelHours"]) body[k] = Number(a[k]);
    putSettings(body, "Regeln gespeichert.");
  }

  panel.addEventListener("submit", (e) => {
    const f = e.target.closest('[data-form="week"]'); if (!f) return;
    e.preventDefault();
    const weekly = [];
    for (let d = 1; d <= 7; d++) {
      if (!f[`on${d}`].checked) continue;
      const startMin = minOf(f[`from${d}`].value), end = minOf(f[`to${d}`].value);
      const endMin = end === 1439 ? 1440 : end;
      if (startMin === null || endMin === null || startMin >= endMin) { say(`${DAYS[d - 1]}: Die Zeit muss beginnen, bevor sie endet.`, false); return; }
      weekly.push({ weekday: d, startMin, endMin });
    }
    S.editWeek = false;
    putSettings({ weekly }, "Zeiten gespeichert.");
  });

  panel.addEventListener("click", async (e) => {
    const b = e.target.closest("[data-act]"); if (!b) return;
    const id = b.dataset.id, act = b.dataset.act;
    const booking = (path, done) => run(() => P.api("POST", `/bookings/${encodeURIComponent(id)}/${path}`, {}), done);
    if (act === "toggle") putSettings({ enabled: !S.settings.enabled }, S.settings.enabled ? "Buchung ist aus." : "Buchung ist an.");
    else if (act === "week") { S.editWeek = !S.editWeek; draw(); }
    else if (act === "confirm") booking("confirm", "Termin bestätigt.");
    else if (act === "decline" || act === "cancel") {
      const ok = await P.ask({ title: act === "cancel" ? "Termin absagen?" : "Anfrage ablehnen?", text: "Die Firma bekommt eine E-Mail.", confirm: act === "cancel" ? "Absagen" : "Ablehnen", danger: true });
      if (ok) booking(act, act === "cancel" ? "Termin abgesagt." : "Anfrage abgelehnt.");
    }
    else if (act === "type-new") editType(null);
    else if (act === "type-edit") editType(S.types.find((t) => t.id === id));
    else if (act === "rules") editRules();
    else if (act === "day-add") {
      const a = await P.ask({ title: "Freier Tag", confirm: "Hinzufügen", fields: [{ name: "day", label: "Tag", type: "date", required: true }] });
      if (a && a.day && !S.blocked.includes(a.day)) run(() => P.api("PUT", "/me/booking/blocked-days", { days: [...S.blocked, a.day].sort() }), "Freier Tag gespeichert.");
    }
    else if (act === "day-del") run(() => P.api("PUT", "/me/booking/blocked-days", { days: S.blocked.filter((d) => d !== id) }), "Freier Tag entfernt.");
  });

  P.register("termine", load);
  P.ready.then(() => {
    const role = P.me() && P.me().staffRole;
    if (role !== "owner" && role !== "admin") document.querySelector('[data-tab="termine"]').hidden = true;
  });
})();
