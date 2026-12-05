// /admin – Rechnungen: alle Rechnungen, die der App-Server für die Konten erstellt hat
// (eigene Rechnungen XY-JJJJ-NNNNN, Stornos und Altrechnungen von Stripe).
// Dieselben Routen wie die Seite „Rechnungen“ in der Xyntal-App (server/src/admin/invoices.ts):
//   GET /admin/invoices, /admin/invoices/summary, /admin/invoices/:id/pdf, /admin/invoices/export
// Nur lesend; die Rechte (billing.manage) prüft der App-Server, PDF und Export stehen im Audit-Log.
//
// Aufbau wie admin-vouchers.js:
//   1. Modell  – reine Funktionen ohne DOM, geprüft in tests/admin-invoices.cjs.
//   2. Ansicht – Umsatz und Grenzen oben, darunter Suche, Zeitraum, Export und die Liste.
(() => {
  // ---------- 1. Modell ----------
  const PAGE = 50;
  const STATUS = {
    paid: ["Bezahlt", "ok"], cancelled: ["Storniert", "danger"], partially_refunded: ["Teilweise erstattet", "warn"],
    cancellation: ["Storno", "warn"], legacy: ["Alt (Stripe)", ""],
  };
  const MONTHS = ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"];
  const LIMITS = { previous25k: "Vorjahr unter 25.000 €", current25k: "Laufendes Jahr: 25.000 €", current100k: "Laufendes Jahr: 100.000 € (harte Grenze)" };
  const money = (cents, currency = "eur") =>
    (Number(cents || 0) / 100).toLocaleString("de-DE", { style: "currency", currency: String(currency || "eur").toUpperCase() });
  const day = (iso) => { const d = new Date(iso || ""); return Number.isNaN(d.getTime()) ? "–" : d.toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric" }); };
  const germanDay = (ymd) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(ymd || ""); return m ? `${m[3]}.${m[2]}.${m[1]}` : ""; };
  function period(i) {
    if (!i.serviceFrom && !i.serviceTo) return "";
    if (!i.serviceTo || i.serviceTo === i.serviceFrom) return germanDay(i.serviceFrom);
    return `${germanDay(i.serviceFrom)} – ${germanDay(i.serviceTo)}`;
  }
  const customer = (c) => [c && c.company, c && c.name].filter(Boolean).join(", ") || (c && c.email) || "Unbekannt";
  // Anteil an einer Grenze in Prozent (0–100), für den Balken
  const share = (cents, limit) => (limit > 0 ? Math.max(0, Math.min(100, Math.round((Number(cents || 0) / limit) * 100))) : 0);
  const tone = (pct) => (pct >= 100 ? "danger" : pct >= 80 ? "warn" : "ok");
  // Suche und Zeitraum → Query-String (leere Felder fehlen); { error } bei falschem Zeitraum
  function query(f, offset = 0, withPage = true) {
    const from = String(f.from || "").trim(), to = String(f.to || "").trim(), q = String(f.q || "").trim();
    if (from && to && from > to) return { error: "„Von“ darf nicht nach „Bis“ liegen." };
    const p = new URLSearchParams();
    if (q) p.set("q", q.slice(0, 200));
    if (from) p.set("from", from);
    if (to) p.set("to", to);
    if (withPage) { p.set("limit", String(PAGE)); if (offset) p.set("offset", String(offset)); }
    const s = p.toString();
    return { qs: s ? `?${s}` : "" };
  }

  const model = { PAGE, STATUS, LIMITS, MONTHS, money, day, germanDay, period, customer, share, tone, query };
  if (typeof window === "undefined") return;
  window.XyntalAdminInvoices = model;

  const X = window.XyntalApp, P = window.XyntalAdminPlatform;
  if (!X || !P || typeof P.register !== "function") return;
  const { esc } = X;
  const panel = document.querySelector('[data-panel="invoices"]');
  if (!panel) return;

  // ---------- 2. Ansicht ----------
  const S = { invoices: [], total: 0, filter: { q: "", from: "", to: "" }, busy: false };
  const pill = (text, t = "") => `<span class="xa-pill ${t ? `xa-pill-${t}` : ""}">${esc(text)}</span>`;

  function say(text, ok = true) {
    const line = panel.querySelector("[data-xi-msg]"); if (!line) return;
    line.classList.toggle("is-error", !ok);
    line.textContent = text;
  }

  function frame() {
    panel.innerHTML = `
      <div class="panel-heading"><div><p class="admin-kicker">ABRECHNUNG</p><h2>Rechnungen</h2>
        <p class="hint">Jede Buchung bekommt automatisch eine eigene Rechnung für das Konto (fortlaufende Nummer, PDF per Mail). Hier siehst du alle – mit Umsatz, Kleinunternehmer-Grenzen, PDF und Export für die Buchhaltung.</p></div></div>
      <p class="admin-message" data-xi-msg role="status"></p>
      <div data-xi-summary><p class="xa-loading" role="status">Umsatz wird geladen …</p></div>
      <form class="xa-card xa-inline xi-filter" data-xi-filter>
        <div class="xa-row">
          <label>Suchen<input type="search" name="q" maxlength="200" placeholder="Nummer, Name, Firma oder E-Mail"></label>
          <label>Von<input type="date" name="from"></label>
          <label>Bis<input type="date" name="to"></label>
        </div>
        <div class="row-actions"><button>Anzeigen</button><button type="button" data-xi-reset>Zurücksetzen</button><button type="button" data-xi-export>Export (CSV + PDFs)</button>
          <span class="hint">Der Export nimmt den gewählten Zeitraum, ohne Suche.</span></div>
      </form>
      <div data-xi-list><p class="xa-loading" role="status">Wird geladen …</p></div>`;
    const form = panel.querySelector("[data-xi-filter]");
    form.addEventListener("submit", (e) => { e.preventDefault(); S.filter = Object.fromEntries(new FormData(form)); list(); });
    panel.querySelector("[data-xi-reset]").addEventListener("click", () => { form.reset(); S.filter = { q: "", from: "", to: "" }; list(); });
    panel.querySelector("[data-xi-export]").addEventListener("click", (e) => exportZip(e.currentTarget, Object.fromEntries(new FormData(form))));
    panel.querySelector("[data-xi-list]").addEventListener("click", onAction);
  }

  function drawSummary(s) {
    const box = panel.querySelector("[data-xi-summary]"); if (!box) return;
    box.innerHTML = `
      <div class="xa-stats">
        <article class="xa-stat"><span>Umsatz ${esc(MONTHS[s.currentMonth.month - 1] || "")} ${esc(s.currentMonth.year)}</span><b>${esc(money(s.currentMonth.cents))}</b></article>
        <article class="xa-stat"><span>Umsatz ${esc(s.currentYear.year)}</span><b>${esc(money(s.currentYear.cents))}</b></article>
        <article class="xa-stat"><span>Umsatz ${esc(s.previousYear.year)}</span><b>${esc(money(s.previousYear.cents))}</b></article>
      </div>
      <div class="xa-card xi-limits"><h3 class="xa-h3">Kleinunternehmer (§ 19 UStG)</h3>${(s.limits || []).map((l) => {
        const pct = share(l.cents, l.limitCents);
        return `<div class="xi-limit"><div class="xi-limit-head"><span>${esc(LIMITS[l.key] || l.key)}</span><small>${esc(money(l.cents))} von ${esc(money(l.limitCents))} · ${pct} %</small></div>
          <div class="xi-bar"><i class="xi-bar-${tone(pct)}" style="width:${pct}%"></i></div></div>`;
      }).join("")}<p class="hint">Umsatz nach Zahlungseingang, Erstattungen abgezogen.</p></div>`;
  }

  function drawList() {
    const box = panel.querySelector("[data-xi-list]"); if (!box) return;
    if (!S.invoices.length) { box.innerHTML = `<p class="xa-empty">${S.filter.q || S.filter.from || S.filter.to ? "Keine Rechnung passt zur Suche." : "Noch keine Rechnungen."}</p>`; return; }
    box.innerHTML = `<p class="hint">${S.invoices.length} von ${S.total} Rechnungen</p>
      <div class="table-wrap"><table class="xv-table xi-table"><thead><tr><th>Nummer</th><th>Datum</th><th>Kunde</th><th>Leistung</th><th>Betrag</th><th>Status</th><th></th></tr></thead><tbody>${S.invoices.map((i) => {
        const [label, t] = STATUS[i.status] || [i.status, ""];
        const c = i.customer || {};
        const ref = i.cancelsNumber ? `Storno zu ${i.cancelsNumber}` : i.cancelledByNumber ? `Storno: ${i.cancelledByNumber}` : "";
        return `<tr>
          <td><code class="xv-code">${esc(i.number || "–")}</code>${ref ? `<small class="xv-note">${esc(ref)}</small>` : ""}</td>
          <td>${esc(day(i.issuedAt))}</td>
          <td><button class="xv-link" data-act="customer" data-q="${esc(c.email || c.name || "")}" title="Alle Rechnungen dieses Kontos">${esc(customer(c))}</button>
            ${c.email && customer(c) !== c.email ? `<small class="xv-note">${esc(c.email)}</small>` : ""}${i.accountDeleted ? pill("Konto gelöscht", "warn") : ""}</td>
          <td>${esc(i.description || "–")}${period(i) ? `<small class="xv-note">${esc(period(i))}</small>` : ""}</td>
          <td class="xi-amount">${esc(money(i.totalCents, i.currency))}</td>
          <td>${pill(label, t)}</td>
          <td><div class="row-actions">${i.kind === "legacy"
            ? (i.pdfUrl ? `<a class="btn btn-small btn-ghost" href="${esc(i.pdfUrl)}" target="_blank" rel="noopener">PDF</a>` : "")
            : `<button data-act="pdf" data-id="${esc(i.id)}" data-number="${esc(i.number)}">PDF</button>`}</div></td></tr>`;
      }).join("")}</tbody></table></div>
      ${S.invoices.length < S.total ? `<div class="row-actions"><button data-act="more">Weitere laden</button></div>` : ""}`;
  }

  async function onAction(e) {
    const b = e.target.closest("button[data-act]"); if (!b || S.busy) return;
    if (b.dataset.act === "customer") {
      const form = panel.querySelector("[data-xi-filter]");
      form.q.value = b.dataset.q; S.filter = Object.fromEntries(new FormData(form)); list(); return;
    }
    if (b.dataset.act === "more") { list(S.invoices.length); return; }
    if (b.dataset.act === "pdf") {
      b.disabled = true;
      try { await X.download(`/admin/invoices/${encodeURIComponent(b.dataset.id)}/pdf`, `${b.dataset.number || "rechnung"}.pdf`); }
      catch (err) { say(P.reason(err), false); }
      finally { b.disabled = false; }
    }
  }

  async function exportZip(button, f) {
    const r = query({ from: f.from, to: f.to }, 0, false); if (r.error) { say(r.error, false); return; }
    button.disabled = true; say("Export wird erstellt …");
    try { await X.download(`/admin/invoices/export${r.qs}`, "rechnungen.zip"); say("Export heruntergeladen."); }
    catch (err) { say(P.reason(err), false); }
    finally { button.disabled = false; }
  }

  async function list(offset = 0) {
    const r = query(S.filter, offset); if (r.error) { say(r.error, false); return; }
    S.busy = true; say("");
    try {
      const d = await P.api("GET", `/admin/invoices${r.qs}`);
      S.invoices = offset ? S.invoices.concat(d.invoices || []) : d.invoices || [];
      S.total = d.total || 0;
      drawList();
    } catch (err) { say(P.reason(err), false); }
    finally { S.busy = false; }
  }

  async function load() {
    if (!panel.querySelector("[data-xi-filter]")) frame();
    P.api("GET", "/admin/invoices/summary").then(drawSummary, (err) => {
      const box = panel.querySelector("[data-xi-summary]");
      if (box) box.innerHTML = `<p class="xa-empty">Umsatz konnte nicht geladen werden: ${esc(P.reason(err))}</p>`;
    });
    await list();
  }

  P.register("invoices", load);
})();
