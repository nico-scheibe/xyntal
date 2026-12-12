// /tarif – Community-Abos: für jede Community, deren Besitzer man ist, die Stufe buchen oder
// wechseln (GET /billing/communities, POST /billing/community/checkout des App-Servers).
// Bezahlt wird pro Community, Mitglieder zahlen nichts. Von /preise kommt die gewünschte
// Stufe als ?community=Growth|Scale|Max (und ?zeitraum=jahr) mit.
(() => {
  const X = window.XyntalApp;
  const box = document.getElementById("community-billing");
  if (!X || !box) return;
  const { esc } = X;
  const notice = document.getElementById("notice");
  const en = () => (window.XyntalI18n ? window.XyntalI18n.get() === "en" : document.documentElement.lang === "en");
  const T = (de, eng) => (en() ? eng : de);
  const locale = () => (en() ? "en-GB" : "de-DE");
  const price = (cents) => {
    const v = Number(cents || 0) / 100;
    return v.toLocaleString(locale(), { style: "currency", currency: "EUR", minimumFractionDigits: v % 1 === 0 ? 0 : 2 });
  };
  const day = (iso) => {
    const d = new Date(iso || "");
    return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString(locale(), { day: "numeric", month: "long", year: "numeric" });
  };
  const say = (text, kind = "") => { if (notice) notice.innerHTML = text ? `<p class="xm-status ${kind}" role="status">${esc(text)}</p>` : ""; };
  const params = new URLSearchParams(location.search);
  const wanted = (params.get("community") || "").toLowerCase();
  const returnTo = location.origin + location.pathname;

  let data = null, picked = "", cycle = params.get("zeitraum") === "jahr" ? "year" : "month", busy = false;
  // Rang der Stufen für „Upgrade“/„Wechseln“: Starter (Free) zuerst
  const rank = (id) => ["Free", "Plus", "Pro", "Ultra"].indexOf(id);

  function planRow(c, p) {
    const amount = cycle === "year" ? p.yearlyPriceCents : p.priceCents;
    const per = cycle === "year" ? T("Jahr", "year") : T("Monat", "month");
    const trial = cycle === "month" && !c.subscribed && p.trialDays > 0
      ? `<span class="tfc-trial">${esc(T(`${p.trialDays} Tage kostenlos testen`, `${p.trialDays}-day free trial`))}</span>` : "";
    let action;
    if (c.plan === p.id && c.subscribed) action = `<span class="xm-pill">${esc(T("Aktuelle Stufe", "Current tier"))}</span>`;
    else if (c.subscribed && !c.paidByYou) action = "";
    else {
      const label = !c.subscribed ? T(`${p.name} buchen`, `Book ${p.name}`) : rank(p.id) > rank(c.plan) ? T(`Auf ${p.name} upgraden`, `Upgrade to ${p.name}`) : T(`Zu ${p.name} wechseln`, `Switch to ${p.name}`);
      const off = busy || data.configured === false;
      action = `<button class="btn btn-small${c.subscribed ? " btn-ghost" : ""}" type="button" data-community-plan="${esc(p.id)}"${off ? " disabled" : ""}>${esc(label)}</button>`;
    }
    const hot = wanted && p.name.toLowerCase() === wanted && c.plan !== p.id;
    return `
      <li class="tfc-row${hot ? " tfc-row--hot" : ""}">
        <div class="tfc-name"><b data-no-i18n>${esc(p.name)}</b><span>${esc(T(`bis ${p.members.toLocaleString(locale())} Mitglieder`, `up to ${p.members.toLocaleString(locale())} members`))}</span></div>
        <div class="tfc-price"><b>${esc(price(amount))}</b><span>/ ${esc(per)}</span>${trial}</div>
        <div class="tfc-action">${action}</div>
      </li>`;
  }

  function render() {
    if (!data) return;
    const list = data.communities || [];
    if (!list.length) {
      box.innerHTML = `
        <section class="xm-detail xm-billing tf-tile" id="tf-community" aria-labelledby="community-head">
          <h2 id="community-head">${esc(T("Community-Abos", "Community plans"))}</h2>
          <p class="xm-billing-text">${esc(T("Du besitzt noch keine Community. Leg in der Xyntal-App eine an – Starter ist kostenlos, Growth, Scale und Max buchst du dann hier.", "You don't own a community yet. Create one in the Xyntal app – Starter is free, and you book Growth, Scale or Max here."))}</p>
        </section>`;
      return;
    }
    if (!list.some((c) => c.id === picked)) picked = list[0].id;
    const c = list.find((x) => x.id === picked);
    const status = c.subscribed
      ? (c.paidByYou
        ? T(`${c.planName} ist gebucht${c.renewsAt ? `, nächste Abrechnung am ${day(c.renewsAt)}` : ""}. Ein Wechsel wird anteilig verrechnet.`, `${c.planName} is booked${c.renewsAt ? `, next billing on ${day(c.renewsAt)}` : ""}. A switch is prorated.`)
        : T(`${c.planName} wird von einem anderen Konto bezahlt. Nur dieses Konto kann die Stufe ändern.`, `${c.planName} is paid by another account. Only that account can change the tier.`))
      : c.plan === "Free"
        ? T("Starter ist kostenlos: bis 25 Mitglieder. Mit einer bezahlten Stufe wächst deine Community weiter.", "Starter is free: up to 25 members. A paid tier lets your community grow further.")
        : T(`${c.planName} wurde von Xyntal freigeschaltet.`, `${c.planName} was unlocked by Xyntal.`);
    box.innerHTML = `
      <section class="xm-detail xm-billing tf-tile" id="tf-community" aria-labelledby="community-head">
        <div class="xm-billing-head">
          <h2 id="community-head">${esc(T("Community-Abos", "Community plans"))}</h2>
          <div class="tfc-cycle" role="group" aria-label="${esc(T("Abrechnung", "Billing"))}">
            <button type="button" data-community-cycle="month" aria-pressed="${cycle === "month"}">${esc(T("Monatlich", "Monthly"))}</button>
            <button type="button" data-community-cycle="year" aria-pressed="${cycle === "year"}">${esc(T("Jährlich", "Yearly"))}</button>
          </div>
        </div>
        ${list.length > 1
          ? `<label class="tfc-pick"><span class="tf-label">${esc(T("Community", "Community"))}</span><select data-community-pick>${list.map((x) => `<option value="${esc(x.id)}"${x.id === picked ? " selected" : ""}>${esc(x.name)} · ${esc(x.planName)}</option>`).join("")}</select></label>`
          : `<p class="tf-big tf-big--acc tfc-title">${esc(c.name)}</p>`}
        <p class="xm-billing-text">${esc(status)}</p>
        <ul class="tfc-rows">${(data.plans || []).map((p) => planRow(c, p)).join("")}</ul>
        <p class="xm-billing-hint">${esc(data.configured === false
          ? T("Zahlungen sind auf diesem Server noch nicht eingerichtet.", "Payments are not set up on this server yet.")
          : T("Bezahlt wird pro Community, Mitglieder zahlen nichts. Endpreise in Euro, keine Umsatzsteuer (Kleinunternehmer nach § 19 UStG). Jährlich: die ersten 12 Monate zum Jahrespreis, danach monatlich kündbar.", "Paid per community, members pay nothing. Final prices in euros, no VAT (small business under § 19 UStG). Yearly: the first 12 months at the yearly price, then cancellable monthly."))}</p>
      </section>`;
  }

  async function load() {
    try {
      data = await X.api("GET", "/billing/communities", undefined, { silent: true });
      render();
      if (wanted && location.hash !== "#community") box.scrollIntoView({ block: "start" });
    } catch {
      // Abgemeldet oder älterer App-Server: der Bereich bleibt leer, /tarif zeigt den Rest.
      data = null;
      box.innerHTML = "";
    }
  }

  async function book(planId, button) {
    if (busy) return;
    busy = true;
    say("");
    button.disabled = true;
    button.textContent = T("Weiter zu Stripe …", "On to Stripe …");
    try {
      const r = await X.api("POST", "/billing/community/checkout", { communityId: picked, plan: planId, interval: cycle, returnTo });
      if (r && r.url) { location.href = r.url; return; }
      if (r && r.changed) say(T("Die Stufe ist gewechselt. Die Differenz wird anteilig verrechnet.", "The tier has been switched. The difference is prorated."), "ok");
      else say(T("Stripe hat keinen Link geliefert. Versuch es gleich noch einmal.", "Stripe returned no link. Please try again shortly."), "error");
    } catch (err) {
      say((err && err.message) || T("Das hat nicht geklappt. Versuch es gleich noch einmal.", "That didn't work. Please try again shortly."), "error");
    }
    busy = false;
    await load();
  }

  box.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b || b.disabled || !data) return;
    if (b.dataset.communityCycle) { cycle = b.dataset.communityCycle === "year" ? "year" : "month"; render(); return; }
    if (b.dataset.communityPlan) book(b.dataset.communityPlan, b);
  });
  box.addEventListener("change", (e) => {
    if (e.target.matches("[data-community-pick]")) { picked = e.target.value; render(); }
  });
  document.addEventListener("xyntal:lang", render);
  load();
})();
