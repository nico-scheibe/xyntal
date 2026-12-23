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

  // Arbeitsproben mit Video ([data-fm-video], /studio): lädt erst kurz vor dem Sichtbereich und läuft nur, solange
  // es zu sehen ist. Als blob:, weil der Server .mp4 ohne Videotyp und ohne Range ausliefert (Safari braucht beides).
  // Bei weniger Bewegung oder Datensparmodus startet es nur auf Knopfdruck, ebenso wenn der Browser den Autostart
  // sperrt (iPhone im Stromsparmodus). Der Knopf erscheint erst, wenn er stimmt: Video läuft oder wartet auf Klick.
  document.querySelectorAll("[data-fm-video]").forEach((box) => {
    const play = $(".fm-work__play", box);
    let video, seen = false, stopped = calm || !!navigator.connection?.saveData;
    const sync = () => {
      const on = seen && !stopped;
      play.classList.toggle("is-on", !stopped);
      if (stopped) play.hidden = false;
      if (on && !video) load();
      else if (video?.src) {
        if (on) video.play().catch((e) => { if (e.name === "NotAllowedError") { stopped = true; sync(); } });
        else video.pause();
      }
    };
    async function load() {
      video = Object.assign(document.createElement("video"), { muted: true, loop: true, playsInline: true });
      ["muted", "playsinline"].forEach((a) => video.setAttribute(a, "")); // iOS prüft die Attribute
      video.setAttribute("aria-hidden", "true");
      video.addEventListener("playing", () => { video.classList.add("is-ready"); play.hidden = false; }, { once: true });
      try {
        const res = await fetch(box.dataset.fmVideo);
        if (!res.ok) throw new Error(res.status);
        video.src = URL.createObjectURL(new Blob([await res.arrayBuffer()], { type: "video/mp4" }));
        play.before(video);
        sync();
      } catch { play.hidden = true; } // das Standbild bleibt stehen
    }
    play.addEventListener("click", () => { stopped = !stopped; seen = true; sync(); });
    sync();
    if ("IntersectionObserver" in window) new IntersectionObserver(([e]) => { seen = e.isIntersecting; sync(); }, { threshold: .25 }).observe(box);
  });

  const form = $("[data-fm-form]");
  if (!form) return;
  const status = $("[data-fm-status]");
  const done = $("[data-fm-done]");
  const btn = $("button[type=submit]", form);
  const label = btn.textContent.trim();
  const service = form.dataset.fmForm;
  const api = () => (window.XYNTAL_CONFIG && window.XYNTAL_CONFIG.appApiUrl) || "https://api.xyntal.de";
  // Auf den englischen Seiten (/en/…) übersetzt der Server nur das HTML, nicht die Texte aus diesem Skript
  const EN = {
    "Bitte gib deinen Namen an.": "Please enter your name.",
    "Bitte gib den Namen deiner Firma an.": "Please enter your company name.",
    "Bitte gib eine gültige E-Mail-Adresse an.": "Please enter a valid email address.",
    "Bitte beschreib dein Vorhaben in ein, zwei Sätzen.": "Please describe your project in one or two sentences.",
    "Wird gesendet … ": "Sending … ",
    "Der Server ist gerade nicht erreichbar. Wir haben eine fertige E-Mail an admin@xyntal.com geöffnet.": "The server can't be reached right now. We opened a ready-made email to admin@xyntal.com.",
    "Von hier kamen heute schon mehrere Anfragen. Schreib uns bitte direkt an admin@xyntal.com.": "Several requests already came from here today. Please write to admin@xyntal.com directly.",
    "Das hat nicht geklappt. Schreib uns bitte an admin@xyntal.com.": "That didn't work. Please write to admin@xyntal.com.",
    "Leistung": "Service",
    "Antwort an": "Reply to",
    "noch offen": "not decided yet",
  };
  const tr = (s) => (document.documentElement.lang === "en" && EN[s]) || s;
  const MSG = {
    name: "Bitte gib deinen Namen an.",
    company: "Bitte gib den Namen deiner Firma an.",
    email: "Bitte gib eine gültige E-Mail-Adresse an.",
    goal: "Bitte beschreib dein Vorhaben in ein, zwei Sätzen.",
  };
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const say = (t, err) => { status.textContent = tr(t); status.classList.toggle("is-error", !!err); };

  function mark(name, on) {
    const field = form.elements[name], err = $(`[data-err="${name}"]`, form);
    field.closest(".fm-field").classList.toggle("is-bad", on);
    if (on) field.setAttribute("aria-invalid", "true"); else field.removeAttribute("aria-invalid");
    err.textContent = on ? tr(MSG[name]) : "";
  }
  form.addEventListener("input", (e) => { if (MSG[e.target.name]) mark(e.target.name, false); });

  function sending(on) {
    btn.disabled = on;
    btn.setAttribute("aria-busy", String(on));
    btn.firstChild.textContent = on ? tr("Wird gesendet … ") : `${label.replace(/\s*→$/, "")} `;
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
    // Beschriftungen aus dem Formular (Studio fragt „Projektart“ statt „Budget“)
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
        $("[data-fm-facts]").innerHTML = [[tr("Leistung"), service], [lCo, d.company], [tr("Antwort an"), d.email], [lBu, d.budget || tr("noch offen")]]
          .map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join("");
        form.reset();
        form.hidden = true;
        done.hidden = false;
        done.focus();
      } else if (res.status === 400 && MSG[json.error?.details?.field]) {
        mark(json.error.details.field, true);
        f[json.error.details.field].focus();
      } else if (res.status === 429) {
        say("Von hier kamen heute schon mehrere Anfragen. Schreib uns bitte direkt an admin@xyntal.com.", true);
      } else if (res.status === 404 || res.status >= 500) mailto(d, text);
      else say("Das hat nicht geklappt. Schreib uns bitte an admin@xyntal.com.", true);
    } catch { mailto(d, text); } finally { sending(false); }
  });

  $("[data-fm-again]")?.addEventListener("click", () => {
    done.hidden = true;
    form.hidden = false;
    say("");
    form.elements.name.focus();
  });
})();
