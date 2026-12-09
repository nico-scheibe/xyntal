// Statistik der eigenen Seite xyntal.com/name im Profil (/profil#statistik). RPC get_my_card_stats
// (Migration 20261227120000_links_zeitplan_statistik.sql): Aufrufe, Klicks, Verlauf und Klicks je Link
// für alle; Herkunft, Gerät, Land und Zeiträume über 7 Tage nur mit bezahltem Tarif ('detail').
(() => {
  const box = document.querySelector("[data-cs]");
  if (!box || typeof sb === "undefined" || !sb) return;
  const t = (de) => (window.XyntalI18n ? window.XyntalI18n.t(de) : de);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const body = box.querySelector("[data-cs-body]"), range = box.querySelector("[data-cs-range]");
  const lang = () => (document.documentElement.lang === "en" ? "en-GB" : "de-DE");
  const num = (n) => Number(n || 0).toLocaleString(lang());
  const DEVICE = { mobil: "Handy", tablet: "Tablet", desktop: "Computer", andere: "Andere" };
  const REF = { direkt: "Direkt oder unbekannt", andere: "Andere" };
  let days = 7, detail = false, busy = false;

  const countryName = (code) => {
    if (code === "??") return t("Unbekannt");
    try { return new Intl.DisplayNames([lang()], { type: "region" }).of(code) || code; } catch { return code; }
  };

  // Balken je Tag: Aufrufe hell, Klicks blau daneben
  function chart(series) {
    const w = 600, h = 120, n = series.length || 1, gap = n > 60 ? 0 : 1;
    const max = Math.max(1, ...series.map((d) => Math.max(Number(d.views) || 0, Number(d.clicks) || 0)));
    const bw = w / n, half = Math.max(0.5, (bw - gap) / 2);
    const bars = series.map((d, i) => {
      const x = i * bw, vh = ((Number(d.views) || 0) / max) * (h - 4), ch = ((Number(d.clicks) || 0) / max) * (h - 4);
      const label = `${new Date(d.day).toLocaleDateString(lang())}: ${num(d.views)} ${t("Aufrufe")}, ${num(d.clicks)} ${t("Klicks")}`;
      return `<g><title>${esc(label)}</title><rect class="cs-v" x="${x.toFixed(2)}" y="${(h - vh).toFixed(2)}" width="${half.toFixed(2)}" height="${vh.toFixed(2)}" rx="1"/>`
        + `<rect class="cs-c" x="${(x + half).toFixed(2)}" y="${(h - ch).toFixed(2)}" width="${half.toFixed(2)}" height="${ch.toFixed(2)}" rx="1"/></g>`;
    }).join("");
    return `<svg class="cs-chart" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" role="img" aria-label="${esc(t("Verlauf der Aufrufe und Klicks"))}">${bars}</svg>
      <p class="cs-legend"><span><i style="background:var(--text-2)"></i>${esc(t("Aufrufe"))}</span><span><i style="background:#4C8DFF"></i>${esc(t("Klicks"))}</span></p>`;
  }

  function list(title, items, label) {
    const top = (items || []).slice(0, 8), max = Math.max(1, ...top.map((x) => Number(x.n) || 0));
    if (!top.length) return `<div class="cs-list"><h3>${esc(t(title))}</h3><p class="le-empty">${esc(t("Noch keine Daten."))}</p></div>`;
    return `<div class="cs-list"><h3>${esc(t(title))}</h3><ol>${top.map((x) => `<li><i style="width:${((Number(x.n) || 0) / max) * 100}%"></i><span data-no-i18n>${esc(label(x.name))}</span><b data-no-i18n>${num(x.n)}</b></li>`).join("")}</ol></div>`;
  }

  // Was die Seite auslöst (funnel aus card_stats_for, 20270113120000_seite_wirkung.sql): vom Aufruf bis zur Bewerbung.
  // Anteile beziehen sich auf die Aufrufe im Zeitraum. Fehlt funnel (Migration noch nicht live), bleibt der Teil weg.
  function funnel(f) {
    if (!f || typeof f !== "object") return "";
    const views = Number(f.views) || 0;
    const steps = [["Aufrufe", f.views], ["Link-Klicks", f.clicks], ["Anfragen gestartet", f.requests], ["Bewerbungen", f.applies], ["Neu auf der Warteliste", f.waitlist]];
    return `<div class="cs-funnel"><h3>${esc(t("Was deine Seite auslöst"))}</h3><ol>${steps.map(([label, n], i) => {
      const v = Number(n) || 0, share = i && views ? Math.round((v / views) * 1000) / 10 : null;
      return `<li><span>${esc(t(label))}</span><b data-no-i18n>${num(v)}</b>${share === null ? "" : `<small data-no-i18n>${share.toLocaleString(lang())} %</small>`}</li>`;
    }).join("")}</ol></div>`;
  }

  function render(s) {
    detail = !!s.detail;
    range.querySelectorAll("button").forEach((b) => {
      const d = Number(b.dataset.days);
      b.setAttribute("aria-pressed", String(d === days));
      b.disabled = !detail && d > 7;
      b.title = !detail && d > 7 ? t("Längere Zeiträume mit Plus") : "";
    });
    const links = (s.links || []).filter((l) => (Number(l.all_time) || 0) > 0 || (Number(l.clicks) || 0) > 0);
    const linkItems = (s.links || []).map((l) => ({ name: l.title, n: l.clicks })).filter((x) => x.n > 0).sort((a, b) => b.n - a.n);
    body.innerHTML = `
      <dl class="cs-totals">
        <div><dt>${esc(t("Aufrufe"))}</dt><dd data-no-i18n>${num(s.totals && s.totals.views)}</dd></div>
        <div><dt>${esc(t("Klicks"))}</dt><dd data-no-i18n>${num(s.totals && s.totals.clicks)}</dd></div>
        <div><dt>${esc(t("Aufrufe insgesamt"))}</dt><dd data-no-i18n>${num(s.all_time && s.all_time.views)}</dd></div>
        <div><dt>${esc(t("Klicks insgesamt"))}</dt><dd data-no-i18n>${num(s.all_time && s.all_time.clicks)}</dd></div>
      </dl>
      ${chart(s.series || [])}
      ${funnel(s.funnel)}
      <div class="cs-grid">
        ${list("Klicks je Link", linkItems, (n) => n)}
        ${detail ? list("Herkunft", s.referrers, (n) => t(REF[n] || n)) : ""}
        ${detail ? list("Geräte", s.devices, (n) => t(DEVICE[n] || n)) : ""}
        ${detail ? list("Länder", s.countries, countryName) : ""}
      </div>
      ${detail ? `<p class="hint">${esc(t("Das Land wird aus der Zeitzone des Browsers geschätzt."))}</p>`
        : `<p class="cs-lock">${esc(t("Woher deine Besucher kommen, mit welchem Gerät und aus welchem Land, und Zeiträume bis zu einem Jahr siehst du mit Plus."))} <a href="/preise">${esc(t("Tarife ansehen"))}</a></p>`}
      ${links.length || (s.totals && (s.totals.views || s.totals.clicks)) ? "" : `<p class="le-empty">${esc(t("Sobald jemand deine Seite aufruft, erscheinen hier die Zahlen."))}</p>`}`;
  }

  async function load() {
    if (busy) return;
    busy = true;
    try {
      const { data, error } = await sb.rpc("get_my_card_stats", { p_days: days });
      if (error) throw error;
      render(data || {});
    } catch {
      body.innerHTML = `<p class="le-empty">${esc(t("Die Statistik lässt sich gerade nicht laden. Bitte versuch es später noch einmal."))}</p>`;
    } finally { busy = false; }
  }

  range.addEventListener("click", (e) => {
    const b = e.target.closest("button[data-days]");
    if (!b || b.disabled) return;
    days = Number(b.dataset.days);
    load();
  });

  (async () => {
    const { data: { session } } = await sb.auth.getSession();
    if (!session) return;
    box.hidden = false;
    load();
  })();
})();
