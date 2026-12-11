// /tarif – Tarif und KI-Guthaben des App-Kontos, derselbe Stand wie in der App unter
// Einstellungen → Tarif (GET /billing des App-Servers). Aufladen, Upgrade und das Abo-Portal
// laufen über Stripe; der Server schickt den Browser danach mit ?checkout=… hierher zurück
// (nur auf eine Adresse aus WEBSITE_ORIGINS). Ein bezahlter Checkout wird beim nächsten
// GET /billing mit Stripe abgeglichen – ein Neuladen reicht, kein Webhook nötig.
(() => {
  const X = window.XyntalApp;
  const { esc, t } = X;
  // Tarifkarten, Preisformat und Schalter teilt sich /tarif mit /preise (pages/tarife-kit.js, tarife.css)
  const K = window.XyTarife && window.XyTarife.tiers;
  const box = document.getElementById("billing");
  // Dieselbe Ansicht läuft eingebettet im Profil (Reiter „Tarif & Rechnungen“, profil.html): dort mit
  // eigenem Hinweisplatz, dem Gutschein hinter den Rechnungen (#tarif-voucher) und erst geladen,
  // wenn der Reiter aufgeht (pages/profil-billing.js ruft openTarifTab).
  const panel = document.getElementById("panel-rechnungen");
  const notice = document.getElementById("tarif-notice") || document.getElementById("notice");
  const vBox = document.getElementById("tarif-voucher") || box;
  const returnTo = location.origin + location.pathname + (panel ? "#rechnungen" : "");
  // Zeitraum der Karten; von /preise kommt „Jährlich“ als ?zeitraum=jahr mit
  let data = null, cycle = new URLSearchParams(location.search).get("zeitraum") === "jahr" ? "year" : "month", busy = false;

  const lang = () => (window.XyntalI18n ? window.XyntalI18n.get() : document.documentElement.lang === "en" ? "en" : "de");
  const locale = () => (lang() === "en" ? "en-GB" : "de-DE");
  // Einzelne KI-Aufrufe kosten Bruchteile eines Cents; Guthaben und Budget sind ganze Cent.
  const euro = (cents) => (Number(cents || 0) / 100).toLocaleString(locale(), { style: "currency", currency: "EUR" });
  const price = (cents) => {
    const v = Number(cents || 0) / 100;
    return v.toLocaleString(locale(), { style: "currency", currency: "EUR", minimumFractionDigits: v % 1 === 0 ? 0 : 2 });
  };
  const day = (iso) => {
    const d = new Date(iso || "");
    return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString(locale(), { day: "numeric", month: "long", year: "numeric" });
  };
  // Budgets read as KI-Anfragen, not euros: the server says what one average request
  // costs (measured from real usage, or estimated). Rounded down so a promise never
  // overstates what the money buys.
  const requests = (cents, callCents) => {
    const n = callCents > 0 ? Math.floor(Number(cents || 0) / callCents) : 0;
    if (n < 20) return Math.max(0, n);
    const step = n < 100 ? 5 : n < 1000 ? 10 : 50;
    return Math.floor(n / step) * step;
  };
  // What is left is counted exactly: two requests out of ~775 must show, and the
  // rounded steps above would keep "770 von 770" until the sixth.
  const exactRequests = (cents, callCents) => (callCents > 0 ? Math.max(0, Math.floor(Number(cents || 0) / callCents)) : 0);
  const count = (n) => Number(n).toLocaleString(locale());
  // Tarifnamen sind Markennamen und bleiben unübersetzt. „Start“ ist die alte Id des
  // kostenlosen Tarifs (vor 2026-11) und wird wie „Free“ angezeigt.
  const planName = (id) => (id === "Start" ? "Free" : id);
  const say = (text, kind = "") => { notice.innerHTML = text ? `<p class="xm-status ${kind}" role="status">${esc(text)}</p>` : ""; };
  const fail = (err) => (err && err.message) || t("Das hat nicht geklappt. Versuch es gleich noch einmal.");

  // ---------- Bereiche ----------
  // Herkunft des Tarifs (GET /billing, neuere App-Server): source „subscription“ | „gift“ | „granted“ | „free“,
  // dazu gift = { plan, endsAt, upgradeTo, continueMonthly }. Fehlen die Felder (älterer Server), bleibt alles wie bisher.
  const giftOf = (d) => (d.source === "gift" && d.gift && typeof d.gift === "object" ? d.gift : null);
  const granted = (d) => d.source === "granted";
  // Creator: für das Xchange-Creator-Team, Umfang wie Ultra, nicht käuflich. Er steht nicht im Katalog
  // (plans) und darf auch nie als Karte erscheinen; kein Abo, also kein Portal und kein Kündigen.
  const creator = (d) => d.plan === "Creator";
  const forSale = (plans) => (plans || []).filter((p) => p && p.id !== "Creator");
  // Geschenkt: Upgrade auf größere Tarife (sofort, Monat oder Jahr) läuft über die Karten unter „Alle Tarife“;
  // hier bleibt – wenn erlaubt – derselbe Tarif als Monatsabo ab Geschenkende. Beides über den normalen
  // Checkout (go). Ein Abo zum Verwalten gibt es noch nicht.
  function giftActions(d, g) {
    const plans = forSale(d.plans);
    const ups = (Array.isArray(g.upgradeTo) ? g.upgradeTo : []).filter((id) => typeof id === "string" && id && plans.some((p) => p.id === id));
    const same = plans.find((p) => p.id === g.plan);
    const cont = g.continueMonthly
      ? `<div class="xm-actions"><button class="btn btn-small btn-ghost" type="button" data-continue="${esc(g.plan)}" ${d.configured === false ? "disabled" : ""}>${esc(t("Nach Ablauf weiterlaufen lassen") + (same && same.priceCents > 0 ? ` · ${price(same.priceCents)}${t("/Monat")}` : ""))}</button></div>
        <p class="xm-billing-hint">${esc(t("Erste Zahlung am {date}.").replace("{date}", day(g.endsAt || d.renewsAt)))}</p>`
      : "";
    const up = ups.length ? `<p class="xm-billing-hint">${esc(t("Ein Upgrade startet sofort als Abo; dein Geschenk endet damit."))}</p>` : "";
    return up + cont;
  }

  function planPanel(d) {
    const ai = d.ai || {};
    const free = d.plan === "Free" || d.plan === "Start";
    const g = giftOf(d), byXyntal = granted(d);
    const status = d.locked
      ? t("Die letzte Zahlung ist nicht durchgegangen. Begleiche die Rechnung im Abo-Portal, dann ist Xyntal wieder frei.")
      : free
        ? t("Free ist kostenlos, so lange du willst. Bezahlte Tarife bringen mehr Arbeitsbereiche, Mitglieder, Speicher, Automationen und ein KI-Budget pro Monat.")
        : g
          ? t("Geschenkt bis {date}.").replace("{date}", day(g.endsAt || d.renewsAt))
          : creator(d)
            ? t("Für das Xchange-Creator-Team · nicht käuflich")
          : byXyntal
            ? (d.renewsAt ? t("Von Xyntal freigeschaltet bis {date}.").replace("{date}", day(d.renewsAt)) : t("Von Xyntal freigeschaltet."))
            : d.renewsAt
              // subscribed fehlt bei einem älteren App-Server: dann der allgemeine Satz.
              ? (d.subscribed === false
                ? t("Gutgeschrieben bis {date}. Der Tarif endet dann und verlängert sich nicht.")
                : t("Aktiv bis {date} – dann verlängert er sich, oder er endet, wenn er für eine feste Zeit gutgeschrieben wurde.")).replace("{date}", day(d.renewsAt))
              : t("Aktiv ohne Enddatum.");
    // Geschenk, Freischaltung und gutgeschriebene Zeit haben (noch) kein Abo: kein Portal, kein Kündigen
    const noSub = free || g || byXyntal || creator(d) || d.subscribed === false;
    return `
      <section class="xm-detail xm-billing tf-tile tf-tile--plan">
        <div class="xm-billing-head">
          <h2 class="tf-label">${esc(t("Dein Tarif"))}</h2>
          ${d.locked ? `<span class="xm-pill xm-warn">${esc(t("Zahlung überfällig"))}</span>` : ""}
        </div>
        <p class="tf-big tf-big--acc" data-no-i18n>${esc(planName(d.plan))}</p>
        <p class="xm-billing-text ${d.locked ? "xm-bad" : ""}">${esc(status)}</p>
        ${g && !d.locked ? giftActions(d, g) : ""}
        ${noSub ? "" : `<div class="xm-actions"><button class="btn btn-small" type="button" data-portal>${esc(t("Abo verwalten"))}</button></div>`}
        ${noSub || !ai ? "" : `<p class="xm-billing-hint">${esc(t("Tarif wechseln, Zahlungsmethode, Rechnungen und Kündigung findest du im Abo-Portal von Stripe."))}</p>`}
        ${noSub ? "" : `<p class="xm-billing-hint"><a class="text-link" href="/kuendigen">${esc(t("Verträge hier kündigen"))}</a></p>`}
      </section>`;
  }

  function aiPanel(d) {
    // Free hat keine Xyntal AI (bis auf den einen Profil-Assistenten) und kann
    // deshalb auch kein Guthaben kaufen – statt Paketen nur der Hinweis.
    if (d.entitlements && d.entitlements.ai === false) {
      return `
      <section class="xm-detail xm-billing tf-tile">
        <div class="xm-billing-head"><h2 class="tf-label">${esc(t("Xyntal AI"))}</h2></div>
        <p class="xm-billing-text">${esc(t("Xyntal AI ist Teil der bezahlten Tarife. In Free kannst du dein Profil einmal per KI ausfüllen lassen; ab Plus ist Claude eingebaut, ab Pro mit den stärkeren Claude-Modellen."))}</p>
      </section>`;
    }
    const ai = d.ai || {};
    const call = Number(ai.callCents || 0);
    const included = Number(ai.includedCents || 0);
    const usedCents = Math.min(Number(ai.includedUsedCents || 0), included);
    const credit = Number(ai.creditCents || 0);
    const nearly = included > 0 && ai.reminderShare > 0 && Number(ai.includedUsedCents || 0) >= included * ai.reminderShare;
    const share = included > 0 ? Math.min(100, Math.round((usedCents / included) * 100)) : 0;
    // An older server sends no per-request cost: then the budget stays in euros
    // instead of reading "0 Anfragen".
    const asRequests = call > 0;
    const includedN = requests(included, call);
    const leftN = exactRequests(included - usedCents, call);
    const totalN = exactRequests(included, call);
    const creditN = requests(Math.max(0, credit), call);
    const intro = !asRequests
      ? (included > 0
        ? t("Xyntal AI zahlst du nach Verbrauch: {amount} pro Monat sind in deinem Tarif enthalten, darüber hinaus zahlt dein Guthaben.").replace("{amount}", euro(included))
        : t("Xyntal AI zahlst du nach Verbrauch: jeder Aufruf geht von deinem Guthaben ab."))
      : included > 0
        ? t("In deinem Tarif sind etwa {n} KI-Anfragen pro Monat enthalten. Brauchst du mehr, zahlt dein Guthaben.").replace("{n}", count(includedN))
        : t("Xyntal AI zahlst du nach Verbrauch: jede KI-Anfrage geht von deinem Guthaben ab.");
    // packCredits says what each pack credits, bonus included; an older server
    // sends only the prices, and then a pack credits exactly what it costs.
    const packCredits = Array.isArray(ai.packCredits) ? ai.packCredits : [];
    const packs = (ai.packs || []).map((c, i) => {
      const credit = Number(packCredits[i]) > 0 ? Number(packCredits[i]) : Number(c);
      const bonus = credit > c ? Math.round(((credit - c) / c) * 100) : 0;
      const label = asRequests
        ? t("{n} Anfragen für {amount}").replace("{n}", count(requests(credit, call))).replace("{amount}", price(c))
        : bonus > 0
          ? t("{amount} aufladen, {credit} Guthaben").replace("{amount}", price(c)).replace("{credit}", price(credit))
          : t("{amount} aufladen").replace("{amount}", price(c));
      const tag = bonus > 0 ? ` <span class="xm-pack-bonus">${esc(t("+{p} % Bonus").replace("{p}", count(bonus)))}</span>` : "";
      return `<button class="btn btn-small" type="button" data-pack="${esc(c)}" ${d.configured ? "" : "disabled"}>${esc(label)}${tag}</button>`;
    }).join("");
    // Zwei Kacheln neben „Dein Tarif“: das Inklusiv-Budget des Monats (nur wenn der Tarif eins hat)
    // und das Guthaben mit den Aufladepaketen. Die große Zahl ist, was noch übrig ist.
    const introLine = `<p class="xm-billing-text">${esc(intro)}</p>`;
    const includedTile = included > 0 ? `
      <section class="xm-detail xm-billing tf-tile">
        <div class="xm-billing-head"><h2 class="tf-label">${esc(t("Diesen Monat inklusive"))}</h2></div>
        <p class="tf-big${nearly ? " xm-warn-text" : ""}">${esc(asRequests ? count(leftN) : euro(included - usedCents))}</p>
        <p class="xm-billing-text">${esc(asRequests
          ? t("übrig von etwa {total} Anfragen").replace("{total}", count(totalN))
          : t("übrig von {total}").replace("{total}", euro(included)))}</p>
        <div class="xm-billing-bar${nearly ? " xm-nearly" : ""}" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${share}" aria-label="${esc(t("Inklusive Anfragen verbraucht"))}"><i style="width:${share}%"></i></div>
        <p class="xm-billing-hint">${esc(t("Setzt sich am {date} zurück.").replace("{date}", day(ai.resetsAt)))}</p>
        ${nearly && ai.available ? `<p class="xm-billing-text xm-warn-text">${esc(credit > 0
          ? t("Die inklusiven Anfragen dieses Monats sind fast aufgebraucht – danach zahlt dein Guthaben.")
          : t("Die inklusiven Anfragen dieses Monats sind fast aufgebraucht – lade Guthaben auf, damit Xyntal AI danach weiterläuft."))}</p>` : ""}
        ${introLine}
      </section>` : "";
    return `${includedTile}
      <section class="xm-detail xm-billing tf-tile">
        <div class="xm-billing-head"><h2 class="tf-label">${esc(t("Aus deinem Guthaben"))}</h2></div>
        <p class="tf-big${credit > 0 ? "" : " xm-warn-text"}">${esc(euro(Math.max(0, credit)))}</p>
        ${asRequests ? `<p class="xm-billing-text">${esc(t("etwa {n} Anfragen").replace("{n}", count(creditN)))}</p>` : ""}
        ${included > 0 ? "" : introLine}
        ${!ai.available && ai.reason ? `<p class="xm-billing-text xm-warn-text" data-no-i18n>${esc(ai.reason)}</p>` : ""}
        <div class="xm-actions">${packs}</div>
        ${d.configured ? "" : `<p class="xm-billing-hint">${esc(t("Zahlungen sind auf diesem Server noch nicht eingerichtet."))}</p>`}
      </section>
      <p class="xm-billing-hint tf-note">${esc(t(ai.callEstimateMeasured
          ? "Eine Anfrage ist ein durchschnittlicher KI-Aufruf der letzten 30 Tage – eine Frage an den Assistenten, ein Agenten-Lauf oder eine Zusammenfassung. Aufgaben mit vielen Schritten zählen mehr, kurze Fragen weniger. Guthaben verfällt nie und wird nie automatisch abgebucht."
          : "Eine Anfrage ist ein geschätzter durchschnittlicher KI-Aufruf – eine Frage an den Assistenten, ein Agenten-Lauf oder eine Zusammenfassung. Aufgaben mit vielen Schritten zählen mehr, kurze Fragen weniger. Guthaben verfällt nie und wird nie automatisch abgebucht."))}</p>`;
  }

  // Die Grenzen des Tarifs und was davon belegt ist – dieselben Zahlen, an denen der
  // App-Server prüft (entitlements + usage aus GET /billing). Ein älterer Server schickt
  // die Felder nicht; dann entfällt der Bereich.
  function limitsPanel(d) {
    const e = d.entitlements || {};
    if (e.activeAutomations === undefined) return "";
    const a = (d.usage && d.usage.automations) || { active: 0, runsThisMonth: 0 };
    const none = (n) => n === null || n === undefined;
    const limit = (n) => (none(n) ? t("Unbegrenzt") : count(n));
    const ofLimit = (used, n) => (none(n)
      ? t("{used} · ohne Grenze").replace("{used}", count(used))
      : t("{used} von {total}").replace("{used}", count(used)).replace("{total}", count(n)));
    const days = (n) => (none(n) ? t("Unbegrenzt") : n === 1 ? t("1 Tag") : t("{n} Tage").replace("{n}", count(n)));
    const feature = (on, from) => (on ? t("Inklusive") : t(from));
    // Belegung in Prozent für den Balken; ohne Grenze (oder Grenze 0) gibt es keinen.
    const pct = (used, n) => (none(n) || !(n > 0) ? null : Math.min(100, Math.round((used / n) * 100)));
    // Zeile: [Name, Wert, voll?, Prozent für den Balken | null, erst in einem größeren Tarif?]
    const all = [
      [t("Aktive Automationen"), ofLimit(a.active, e.activeAutomations), a.active >= e.activeAutomations, pct(a.active, e.activeAutomations)],
      [t("Automations-Läufe diesen Monat"), ofLimit(a.runsThisMonth, e.automationRunsPerMonth), !none(e.automationRunsPerMonth) && a.runsThisMonth >= e.automationRunsPerMonth, pct(a.runsThisMonth, e.automationRunsPerMonth)],
      [t("Automationen mit Zeitplan"), feature(e.scheduledAutomations, "Ab Plus"), false, null, !e.scheduledAutomations],
      [t("Freigaben und Rückgängig für Automationen"), feature(e.criticalAutomationActions, "Ab Pro"), false, null, !e.criticalAutomationActions],
      [t("KI-Agenten"), limit(e.agents) + (e.hourlyAgents || e.agents === 0 ? "" : " " + t("· höchstens täglich"))],
      [t("Eigene Rollen und Ausnahmen"), feature(e.customRoles, "Ab Pro"), false, null, !e.customRoles],
      [t("Versionen je Datei"), limit(e.versionsPerFile)],
      [t("Lauf-Verlauf und Audit-Log"), days(e.historyDays)],
      [t("Aus dem Papierkorb wiederherstellen"), days(e.trashRestoreDays)],
      [t("Gemerkte Personen"), limit(e.savedMatches)],
    ];
    // Zählbare Grenzen mit Balken oben, alles andere als Liste darunter.
    const meters = all.filter((r) => typeof r[3] === "number");
    const rows = all.filter((r) => typeof r[3] !== "number");
    return `
      <section class="xm-billing tf-limits" id="tf-grenzen">
        <div class="tf-head">
          <h2>${esc(t("Grenzen deines Tarifs"))}</h2>
          <p class="xm-billing-text">${esc(t("Grenzen halten nur Neues auf. Gelöscht wird nichts: Überzählige Automationen pausieren, ältere Versionen und Verlauf bleiben erhalten, und ein größerer Tarif bringt alles zurück."))}</p>
        </div>
        ${meters.length ? `<div class="tf-meters">${meters.map(([label, value, full, p]) => `
          <div class="tf-meter">
            <p><span>${esc(label)}</span><b class="${full ? "xm-warn-text" : ""}">${esc(value)}</b></p>
            <div class="xm-billing-bar${full ? " xm-nearly" : ""}" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${p}" aria-label="${esc(label)}"><i style="width:${p}%"></i></div>
          </div>`).join("")}</div>` : ""}
        <dl class="xm-billing-limits">${rows.map(([label, value, full, , up]) =>
          `<div><dt>${esc(label)}</dt><dd class="${full ? "xm-warn-text" : up ? "tf-up" : ""}">${esc(value)}</dd></div>`).join("")}</dl>
      </section>`;
  }

  // Alle Tarife als Karten, für jedes Konto – in denselben zwei Reihen wie auf /preise.
  // Was der Knopf einer Karte tut, hängt am Konto: Free kauft über den Checkout, ein Abo wechselt
  // im Abo-Portal (der Server lehnt einen zweiten Checkout ab), ein Geschenk kann nur nach oben,
  // eine Freischaltung von Xyntal läuft über uns. Beschreibung und Leistungen kommen vom Server
  // schon in der Seitensprache; die Karten setzt pages/tarife-kit.js (nur esc/textContent).
  const currentId = (d) => (d.plan === "Start" ? "Free" : d.plan);
  function tierCta(p, d) {
    if (p.id === currentId(d)) return { cta: K.cta.current(t("Dein aktueller Tarif")) };
    const g = giftOf(d);
    const free = d.plan === "Free" || d.plan === "Start";
    // Business wechselt nicht über das Abo-Portal (dort nicht im Angebot): ein bezahltes Konto
    // spricht uns für Business an, ein Business-Konto für jeden anderen Tarif.
    const mine = (d.plans || []).find((q) => q.id === currentId(d));
    const viaUs = !free && !g && (p.businessOnly || (mine && mine.businessOnly));
    let cta, pay = true;
    if (p.contactSales || granted(d) || creator(d) || viaUs) { cta = (off) => (off ? K.cta.button({}, t("Kontakt aufnehmen"), true) : K.cta.contact(p)); pay = false; }
    else if (g) {
      const ups = Array.isArray(g.upgradeTo) ? g.upgradeTo : [];
      if (!ups.includes(p.id)) return { cta: K.cta.text(t("Während deines Geschenks nicht wählbar")) };
      cta = (off) => K.cta.button({ "data-upgrade": p.id }, t("Auf {plan} upgraden").replace("{plan}", p.name), off);
    } else if (free) cta = (off) => K.cta.button({ "data-upgrade": p.id }, t("Auf {plan} upgraden").replace("{plan}", p.name), off);
    else cta = (off) => K.cta.button({ "data-portal": "" }, t("Im Abo-Portal wechseln"), off);
    // Zahlung überfällig: alles gesperrt, der Grund steht darunter. Ohne Stripe: nur die Zahlwege gesperrt.
    if (d.locked) return { cta: cta(true), note: t("Begleiche zuerst die offene Rechnung im Abo-Portal.") };
    if (pay && d.configured === false) return { cta: cta(true), note: t("Zahlungen sind auf diesem Server noch nicht eingerichtet.") };
    return { cta: cta(false) };
  }
  function tiersPanel(d) {
    const plans = forSale(d.plans);
    if (!K || !plans.length) return "";
    const call = Number((d.ai || {}).callCents || 0);
    const hot = K.hotOf(plans);
    const cur = currentId(d);
    return `
      <section class="xt xt-section" id="tf-tarife" aria-labelledby="tiers-head">
        <div class="xm-billing-head xt-head">
          <h2 id="tiers-head">${esc(t("Alle Tarife"))}</h2>
          ${K.cycleSwitch(plans, cycle)}
        </div>
        ${K.rows(plans, (p) => ({
          ...tierCta(p, d),
          cycle, callCents: call,
          hot: p === hot,
          current: p.id === cur,
          tag: p.id === cur ? t("Dein Tarif") : p === hot ? t("Einstieg mit KI") : p.businessOnly ? t("Nur für Firmen") : "",
        }))}
        <p class="xt-fine">${esc(t("Endpreise in Euro pro Konto. Es wird keine Umsatzsteuer berechnet (Kleinunternehmer nach § 19 UStG)."))}</p>
      </section>`;
  }

  // Gutschein einlösen (POST /billing/vouchers/redeem): Tage in einem Tarif oder KI-Guthaben.
  // Die Codes legt das Team im Admin-Bereich an (pages/admin-vouchers.js).
  function voucherPanel() {
    return `
      <form class="xm-person xm-voucher" id="tf-gutschein" data-voucher>
        <div class="xm-billing-head"><h2>${esc(t("Gutschein einlösen"))}</h2></div>
        <p class="xm-billing-text">${esc(t("Du hast einen Code für Tarif-Tage oder KI-Guthaben? Gib ihn hier ein."))}</p>
        <div class="xm-voucher-row">
          <input name="code" maxlength="60" autocomplete="off" autocapitalize="characters" spellcheck="false" required aria-label="${esc(t("Gutscheincode"))}" placeholder="${esc(t("Gutscheincode"))}">
          <button class="btn btn-small" type="submit">${esc(t("Einlösen"))}</button>
        </div>
      </form>`;
  }

  function render() {
    if (!data) return;
    // Ein angefangener Code übersteht das Neuzeichnen (die Seite lädt sich jede Minute neu).
    const typed = (vBox.querySelector("[data-voucher] input") || {}).value || "";
    // Beim Neuzeichnen bleiben aufgeklappte Karten offen, und das Zählwerk rollt nicht neu von 0.
    const again = !!(K && box.querySelector(".xt-card[data-plan-id]"));
    const open = K ? K.openIds(box) : [];
    box.innerHTML = `<div class="xm-billing-grid" id="tf-tarif">${planPanel(data)}${aiPanel(data)}</div>${limitsPanel(data)}${tiersPanel(data)}${vBox === box ? voucherPanel() : ""}`;
    if (vBox !== box) vBox.innerHTML = voucherPanel();
    if (typed) vBox.querySelector("[data-voucher] input").value = typed;
    if (K) { K.paintCards(box, forSale(data.plans), cycle, false, again); K.reopen(box, open); }
  }

  async function redeem(form) {
    const code = form.code.value.trim();
    if (busy || !code) return;
    busy = true;
    const button = form.querySelector("button");
    button.disabled = true; button.textContent = t("Wird geprüft …");
    try {
      const { redeemed } = await X.api("POST", "/billing/vouchers/redeem", { code });
      form.code.value = "";
      say(redeemed.kind === "plan"
        ? t("Code eingelöst: {plan} ist bis {date} aktiv.").replace("{plan}", redeemed.plan).replace("{date}", day(redeemed.renewsAt))
        : t("Code eingelöst: {amount} KI-Guthaben gutgeschrieben.").replace("{amount}", euro(redeemed.cents)), "ok");
      busy = false;
      await load();
      return;
    } catch (err) {
      say(fail(err), "error");
    }
    busy = false;
    button.disabled = false; button.textContent = t("Einlösen");
  }
  vBox.addEventListener("submit", (e) => {
    const form = e.target.closest("[data-voucher]");
    if (!form) return;
    e.preventDefault();
    redeem(form);
  });

  // ---------- Geburtsdatum fürs erste App-Konto (wie im Profil unter Matching; der Server prüft: ab 16) ----------
  const birthLimit = () => { const d = new Date(); return [d.getFullYear() - 16, String(d.getMonth() + 1).padStart(2, "0"), String(d.getDate()).padStart(2, "0")].join("-"); };
  let savingBirth = false;
  function askBirthdate() {
    // Neu aufgebaut (z. B. nach Sprachwechsel): ein schon eingetipptes Datum bleibt stehen
    const prev = box.querySelector("[data-birthdate-input]");
    const kept = prev ? prev.value : "";
    box.innerHTML = `<div class="xm-style xm-birth" data-birth>
      <p>${esc(t("Für deinen Tarif brauchen wir einmal dein Geburtsdatum – Xyntal ist ab 16 Jahren."))}</p>
      <div class="xm-birth-row">
        <label>${esc(t("Geburtsdatum"))}
          <input type="date" autocomplete="bday" min="1900-01-01" max="${esc(birthLimit())}" data-birthdate-input>
        </label>
        <button class="btn btn-small btn-primary" type="button" data-birthdate-save>${esc(t("Speichern und weiter"))}</button>
      </div>
      <p class="xm-status" data-birthdate-status role="status" aria-live="polite"></p>
    </div>`;
    if (kept) box.querySelector("[data-birthdate-input]").value = kept;
  }
  const birthSay = (text, kind = "") => {
    const el = box.querySelector("[data-birthdate-status]");
    if (el) { el.textContent = text; el.className = `xm-status${kind ? " " + kind : ""}`; }
  };
  async function sendBirthdate() {
    const input = box.querySelector("[data-birthdate-input]");
    const button = box.querySelector("[data-birthdate-save]");
    if (!input || !button || savingBirth) return;
    const v = input.value;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(v) || v > birthLimit()) {
      birthSay(v ? t("Xyntal ist ab 16 Jahren. Sobald du 16 wirst, bist du herzlich willkommen.") : t("Bitte gib dein Geburtsdatum an."), "error");
      input.focus();
      return;
    }
    savingBirth = true;
    button.disabled = true; button.textContent = t("Wird gespeichert …");
    birthSay("");
    // Auch auf der Website nachtragen, falls es dort noch fehlt (Fehler egal, z. B. schon eingetragen)
    if (typeof sb !== "undefined" && sb) sb.rpc("set_my_birthdate", { p_birthdate: v }).then(() => {}, () => {});
    try {
      // Tauscht die Sitzung mit Geburtsdatum gegen das App-Konto; der App-Server prüft ab 16 erneut.
      await X.session({ birthdate: v });
    } catch (err) {
      savingBirth = false;
      if (err && err.code === "SIGNED_OUT") { load(); return; }
      button.disabled = false; button.textContent = t("Speichern und weiter");
      birthSay(fail(err), "error");
      return;
    }
    savingBirth = false;
    await load();
  }
  box.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && e.target.matches && e.target.matches("[data-birthdate-input]")) { e.preventDefault(); sendBirthdate(); }
  });

  // ---------- Laden ----------
  async function load() {
    try {
      // ?groups=community: die Community-Tarife (eigene Reihe in K.rows) gleich mit.
      data = await X.api("GET", "/billing?groups=community");
      render();
    } catch (err) {
      data = null;
      if (vBox !== box) vBox.innerHTML = "";
      if (err && err.code === "BIRTHDATE_REQUIRED") { askBirthdate(); return; }
      box.innerHTML = err && err.status === 401
        ? `<div class="xm-empty"><p>${esc(t("Logg dich ein, um deinen Tarif und dein KI-Guthaben zu sehen."))}</p><a class="btn btn-small" href="/login?next=tarif">${esc(t("Einloggen"))}</a></div>`
        : `<div class="xm-empty"><p>${esc(fail(err))}</p><button class="btn btn-small btn-ghost" type="button" data-retry>${esc(t("Noch einmal versuchen"))}</button></div>`;
    }
  }

  // Ein Checkout oder das Portal öffnet Stripe im selben Tab; danach kommt man hierher zurück.
  // `options` geht an X.api (z. B. { websiteToken: true } nur für den Abo-Checkout).
  async function go(path, body, button, options) {
    if (busy) return;
    busy = true;
    if (button) { button.disabled = true; button.textContent = t("Weiter zu Stripe …"); }
    try {
      const r = await X.api("POST", path, { ...body, returnTo }, options);
      if (r && r.url) { location.href = r.url; return; }
      say(t("Stripe hat keinen Link geliefert. Versuch es gleich noch einmal."), "error");
    } catch (err) {
      say(fail(err), "error");
    }
    busy = false;
    render();
  }

  box.addEventListener("click", (e) => {
    if (K && data) {
      if (K.moreFromClick(e)) return;
      const next = K.cycleFromClick(e, cycle);
      if (next) { cycle = next; K.paintCards(box, forSale(data.plans), cycle, true); return; }
    }
    const b = e.target.closest("button");
    if (!b || b.disabled) return;
    if (b.hasAttribute("data-retry")) { load(); return; }
    if (b.hasAttribute("data-birthdate-save")) { sendBirthdate(); return; }
    if (b.dataset.pack) { go("/billing/credits/checkout", { cents: Number(b.dataset.pack) }, b); return; }
    // „month“ rechnet der Server bei Business vierteljährlich ab.
    if (b.dataset.upgrade) {
      // Jahr nur, wenn der Tarif es anbietet (tarife-kit.js → intervalOf)
      const p = ((data && data.plans) || []).find((q) => q.id === b.dataset.upgrade);
      const interval = K && p ? K.intervalOf(p, cycle) : cycle === "year" ? "year" : "month";
      go("/billing/checkout", { plan: b.dataset.upgrade, interval }, b, { websiteToken: true });
      return;
    }
    // Geschenk: derselbe Tarif als Monatsabo, erste Zahlung am Geschenkende (rechnet der Server)
    if (b.dataset.continue) { go("/billing/checkout", { plan: b.dataset.continue, interval: "month" }, b, { websiteToken: true }); return; }
    if (b.hasAttribute("data-portal")) { go("/billing/portal", {}, b); return; }
  });

  // Zurück von Stripe: Hinweis zeigen, den Parameter aus der Adresse nehmen.
  const outcome = new URLSearchParams(location.search).get("checkout");
  if (outcome) {
    history.replaceState(null, "", location.pathname + (location.hash || (panel ? "#rechnungen" : "")));
    if (outcome === "success") say(t("Zahlung eingegangen. Dein Tarif bzw. Guthaben ist gebucht."), "ok");
    else if (outcome === "cancelled") say(t("Bezahlung abgebrochen – es wurde nichts berechnet."));
  }

  // Verbrauch aktuell halten: KI-Anfragen in der App ziehen vom Budget ab. Neu geladen
  // wird, wenn man zur Seite zurückkehrt, und jede Minute, solange sie sichtbar ist –
  // still (ein kurzer Ausfall lässt den letzten Stand stehen) und nie mitten in einem
  // Checkout. Gerendert wird nur, wenn sich etwas geändert hat.
  async function refresh() {
    if (busy || !data || document.hidden || (panel && panel.hidden)) return;
    try {
      const next = await X.api("GET", "/billing?groups=community", undefined, { silent: true });
      if (busy || JSON.stringify(next) === JSON.stringify(data)) return;
      data = next;
      render();
    } catch {
      // Der letzte Stand bleibt stehen; der nächste Durchgang versucht es wieder.
    }
  }
  document.addEventListener("visibilitychange", () => { if (!document.hidden) refresh(); });
  window.addEventListener("focus", refresh);
  // Abo vom Team geschenkt bekommen: die Glocke (notifications.js) meldet es live.
  document.addEventListener("xyntal:plan-changed", refresh);
  setInterval(refresh, 60_000);

  // Beschreibung und Feature-Zeilen kommen vom Server in der Seitensprache: neu holen.
  document.addEventListener("xyntal:lang", () => { if (started && !savingBirth) load(); });
  // Erst nach den verzögert geladenen Skripten rendern: sonst steht der Text vor
  // der Übersetzung (i18n.js) auf der Seite, und eingefüllte Sätze wie
  // „Aktiv bis …“ blieben auf Englisch deutsch.
  let started = false;
  const start = () => { if (!started) { started = true; load(); } };
  if (panel) window.openTarifTab = start;
  else if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start, { once: true });
  else start();
})();
