// Für Firmen (/sites, /automate, /build): Einblenden beim Scrollen und das Anfrage-Formular.
// Die Anfrage geht an POST /site/sales-inquiry (dasselbe Postfach wie /unternehmen). Leistung und Budget stehen
// vorn in der Nachricht. Ist der Server nicht erreichbar, öffnet sich eine fertige E-Mail an admin@xyntal.com.
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;

  // Einblenden: einmal, gestaffelt 40 ms innerhalb einer Gruppe ([data-fm-group])
  const items = document.querySelectorAll("[data-fm]");
  if (calm || !("IntersectionObserver" in window)) items.forEach((el) => el.classList.add("is-in"));
  else {
    document.querySelectorAll("[data-fm-group]").forEach((g) => g.querySelectorAll("[data-fm]").forEach((el, i) => el.style.setProperty("--d", `${Math.min(i, 8) * 40}ms`)));
    const io = new IntersectionObserver((list) => list.forEach((e) => {
      if (e.isIntersecting) { e.target.classList.add("is-in"); io.unobserve(e.target); }
    }), { rootMargin: "0px 0px -8% 0px" });
    items.forEach((el) => io.observe(el));
  }

  const form = $("[data-fm-form]");
  if (!form) return;
  const status = $("[data-fm-status]");
  const done = $("[data-fm-done]");
  const btn = $("button[type=submit]", form);
  const label = btn.textContent.trim();
  const service = form.dataset.fmForm;
  const api = () => (window.XYNTAL_CONFIG && window.XYNTAL_CONFIG.appApiUrl) || "https://api.xyntal.de";
  const MSG = {
    name: "Bitte geben Sie Ihren Namen an.",
    company: "Bitte geben Sie den Namen Ihrer Firma an.",
    email: "Bitte geben Sie eine gültige E-Mail-Adresse an.",
    goal: "Bitte beschreiben Sie Ihr Vorhaben in ein, zwei Sätzen.",
  };
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const say = (t, err) => { status.textContent = t; status.classList.toggle("is-error", !!err); };

  function mark(name, on) {
    const field = form.elements[name], err = $(`[data-err="${name}"]`, form);
    field.closest(".fm-field").classList.toggle("is-bad", on);
    if (on) field.setAttribute("aria-invalid", "true"); else field.removeAttribute("aria-invalid");
    err.textContent = on ? MSG[name] : "";
  }
  form.addEventListener("input", (e) => { if (MSG[e.target.name]) mark(e.target.name, false); });

  function sending(on) {
    btn.disabled = on;
    btn.setAttribute("aria-busy", String(on));
    btn.firstChild.textContent = on ? "Wird gesendet … " : `${label.replace(/\s*→$/, "")} `;
  }
  function mailto(d, text) {
    location.href = `mailto:admin@xyntal.com?subject=${encodeURIComponent(`Anfrage ${service}: ${d.company}`)}&body=${encodeURIComponent(`Name: ${d.name}\nFirma: ${d.company}\nE-Mail: ${d.email}\n\n${text}`)}`;
    say("Der Server ist gerade nicht erreichbar. Wir haben eine fertige E-Mail an admin@xyntal.com geöffnet.");
  }

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const f = form.elements;
    const d = { name: f.name.value.trim(), company: f.company.value.trim(), email: f.email.value.trim(), goal: f.goal.value.trim(), budget: f.budget.value };
    Object.keys(MSG).forEach((k) => mark(k, false));
    const ok = { name: d.name.length >= 2, company: d.company.length >= 2, email: /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(d.email), goal: d.goal.length >= 10 };
    const bad = Object.keys(ok).filter((k) => !ok[k]);
    if (bad.length) { bad.forEach((k) => mark(k, true)); f[bad[0]].focus(); say(""); return; }
    // Beschriftungen aus dem Formular (Studio fragt „Kanal oder Marke“ und „Paket“ statt „Firma“ und „Budget“)
    const lab = (id, fb) => (form.querySelector(`label[for="${id}"]`)?.textContent || fb).trim();
    const lCo = lab("f-company", "Firma"), lBu = lab("f-budget", "Budget");
    const text = `Leistung: ${service}\n${lCo}: ${d.company}\n${lBu}: ${d.budget || "noch offen"}\n\n${d.goal}`;
    sending(true);
    say("");
    try {
      const res = await fetch(`${api()}/site/sales-inquiry`, {
        method: "POST", headers: { "content-type": "application/json", "accept-language": "de" },
        body: JSON.stringify({ company: d.company, name: d.name, email: d.email, size: 1, plan: "", pilot: false, message: text, website: f.website.value }),
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok) {
        $("[data-fm-facts]").innerHTML = [["Leistung", service], [lCo, d.company], ["Antwort an", d.email], [lBu, d.budget || "noch offen"]]
          .map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join("");
        form.reset();
        form.hidden = true;
        done.hidden = false;
        done.focus();
      } else if (res.status === 400 && MSG[json.error?.details?.field]) {
        mark(json.error.details.field, true);
        f[json.error.details.field].focus();
      } else if (res.status === 429) {
        say("Von hier kamen heute schon mehrere Anfragen. Schreiben Sie uns bitte direkt an admin@xyntal.com.", true);
      } else if (res.status === 404 || res.status >= 500) mailto(d, text);
      else say("Das hat nicht geklappt. Schreiben Sie uns bitte an admin@xyntal.com.", true);
    } catch { mailto(d, text); } finally { sending(false); }
  });

  $("[data-fm-again]")?.addEventListener("click", () => {
    done.hidden = true;
    form.hidden = false;
    say("");
    form.elements.name.focus();
  });
})();
