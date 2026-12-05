// Profil → Tarif & Rechnungen: die Rechnungen des App-Kontos (GET /billing/invoices des
// App-Servers). Rechnungen gibt es nur für das eigene Konto: Der Server fragt bei Stripe
// ausschließlich den Kunden ab, der zu diesem Konto gehört. Tarif, KI-Guthaben, Grenzen,
// Tarifkarten und Gutschein im selben Reiter zeichnet pages/tarif.js (dieselbe Ansicht wie /tarif).
(() => {
  const X = window.XyntalApp;
  if (!X) return;
  const { esc, t } = X;
  const listBox = document.getElementById("pb-invoices");
  if (!listBox) return;
  let loaded = false;
  // Zurück aus dem Abo-Portal (…/profil?checkout=portal): wieder auf dieser Registerkarte landen.
  if (new URLSearchParams(location.search).get("checkout") === "portal" && !location.hash) {
    history.replaceState(null, "", location.pathname + "#rechnungen");
  }

  const locale = () => ((window.XyntalI18n ? window.XyntalI18n.get() : "de") === "en" ? "en-GB" : "de-DE");
  const money = (cents, currency) =>
    (Number(cents || 0) / 100).toLocaleString(locale(), { style: "currency", currency: (currency || "eur").toUpperCase() });
  const day = (iso) => {
    const d = new Date(iso || "");
    return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString(locale(), { day: "numeric", month: "long", year: "numeric" });
  };
  const STATUS = { paid: "Bezahlt", open: "Offen", void: "Storniert", uncollectible: "Uneinbringlich" };
  const fail = (err) => (err && err.message) || t("Das hat nicht geklappt. Versuch es gleich noch einmal.");
  const signedOut = (err) => err && (err.status === 401 || err.code === "SIGNED_OUT");

  function renderInvoices(list) {
    if (!list.length) {
      listBox.innerHTML = `<p class="hint">${esc(t("Noch keine Rechnungen. Sobald du einen Tarif buchst oder KI-Guthaben kaufst, erscheint die Rechnung hier."))}</p>`;
      return;
    }
    listBox.innerHTML = `<ul class="pb-invoices">${list.map((i) => `
      <li class="pb-invoice">
        <div class="pb-invoice-main">
          <b>${esc(i.description || t("Rechnung"))}</b>
          <small>${esc(day(i.createdAt))}${i.number ? ` · <span data-no-i18n>${esc(i.number)}</span>` : ""}</small>
        </div>
        <div class="pb-invoice-side">
          <span class="pb-amount">${esc(money(i.totalCents, i.currency))}</span>
          <span class="xm-pill ${i.status === "paid" ? "pb-paid" : i.status === "open" || i.status === "uncollectible" ? "pb-open" : ""}">${esc(t(STATUS[i.status] || i.status))}</span>
          ${i.pdf ? `<a class="btn btn-small btn-ghost" href="${esc(i.pdf)}" target="_blank" rel="noopener">PDF</a>` : ""}
          ${i.url ? `<a class="btn btn-small btn-ghost" href="${esc(i.url)}" target="_blank" rel="noopener">${esc(t("Ansehen"))}</a>` : ""}
        </div>
        ${i.status === "open" || i.status === "uncollectible" ? `<p class="pb-invoice-warn">${esc(t(i.status === "open"
          ? "Die Zahlung hat nicht funktioniert – die Buchung ist noch offen. Bezahle die Rechnung über „Ansehen“ oder ändere deine Zahlungsmethode unter „Abo verwalten“."
          : "Die Zahlung ist endgültig fehlgeschlagen – die Buchung ist nicht zustande gekommen. Schreib uns, wenn du Hilfe brauchst."))}</p>` : ""}
      </li>`).join("")}</ul>`;
  }

  async function load() {
    try {
      const inv = await X.api("GET", "/billing/invoices");
      renderInvoices((inv && inv.invoices) || []);
      loaded = true;
    } catch (err) {
      // Ausgeloggt: den Hinweis samt Login-Knopf zeigt schon die Tarif-Ansicht darüber.
      if (signedOut(err)) { listBox.innerHTML = ""; return; }
      // Was Stripe gemeldet hat (ohne Schlüssel), für die Fehlersuche in der Konsole.
      if (err && err.details && err.details.provider) console.warn("Rechnungen:", err.details.provider);
      listBox.innerHTML = `<p class="hint">${esc(fail(err))}</p><div class="btn-row sec-row"><button class="btn btn-small btn-ghost" type="button" data-pb-retry>${esc(t("Noch einmal versuchen"))}</button></div>`;
    }
  }

  listBox.addEventListener("click", (e) => { if (e.target.closest("[data-pb-retry]")) load(); });
  // Abo vom Team geschenkt bekommen: die Glocke (notifications.js) meldet es live.
  document.addEventListener("xyntal:plan-changed", () => { if (loaded) load(); });

  // Geladen wird erst, wenn die Registerkarte aufgeht (profil.js ruft das auf).
  window.openBillingTab = () => { if (window.openTarifTab) window.openTarifTab(); if (!loaded) load(); };
  // Zurück auf der offenen Registerkarte (etwa nach einem Kauf in einem anderen Tab):
  // Tarif und Rechnungen neu holen.
  const panel = document.getElementById("panel-rechnungen");
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && loaded && panel && !panel.hidden) load();
  });
  // Sprungleiste: zum Abschnitt rollen, ohne den Hash zu ändern (#rechnungen bleibt der Reiter).
  if (panel) panel.addEventListener("click", (e) => {
    const a = e.target.closest("[data-tf-jump]");
    const el = a && document.getElementById(a.dataset.tfJump);
    if (!a) return;
    e.preventDefault();
    if (el) el.scrollIntoView({ block: "start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  });
})();
