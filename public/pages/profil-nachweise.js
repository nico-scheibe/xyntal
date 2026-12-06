// Profil · Matching: Nachweise zu den Skills – woher man etwas kann (Studium, Ausbildung, Beruf,
// Projekt, Kurs, selbst gelernt), mit Link oder eigenem Xyntal-Projekt. Gespeichert auf dem
// App-Server (PUT /profile/skill-evidence, immer die ganze Liste); zählt dort fürs Vertrauen im Matching.
// Nachweise gibt es nur für gespeicherte Skills – neue Skills erst oben speichern.
(() => {
  const X = window.XyntalApp;
  const host = document.querySelector("[data-proofs]");
  if (!X || !host || !X.proofItemHtml) return;
  const { esc, t } = X;
  const PER_SKILL = 5, TOTAL = 40;
  const state = { skills: [], evidence: [], projects: [], open: "", edit: null, busy: false, msg: "", msgKind: "", ready: false };
  let projectsLoaded = false;

  document.addEventListener("xyntal:matching-profile", (e) => {
    const p = e.detail && e.detail.profile;
    if (!p) return;
    state.skills = Array.isArray(p.skills) ? p.skills.slice() : [];
    state.evidence = Array.isArray(p.skillEvidence) ? p.skillEvidence.slice() : [];
    if (state.open && !state.skills.includes(state.open)) { state.open = ""; state.edit = null; }
    render();
    if (!projectsLoaded) {
      projectsLoaded = true;
      X.api("GET", "/profile/skill-evidence", undefined, { silent: true })
        .then((r) => { state.ready = true; state.projects = r.projects || []; state.evidence = r.evidence || state.evidence; render(); })
        .catch(() => { projectsLoaded = false; });
    }
  });

  const forSkill = (skill) => state.evidence.filter((e) => e.skill === skill);
  const idOf = (skill) => `xm-proof-${state.skills.indexOf(skill)}`;

  function render() {
    const keep = document.activeElement && host.contains(document.activeElement) ? document.activeElement.dataset.focusKey || "" : "";
    // Erst zeigen, wenn der App-Server Nachweise kennt (ältere Server: Bereich bleibt weg)
    if (!state.ready || !state.skills.length) {
      host.innerHTML = "";
      host.hidden = true;
      return;
    }
    host.hidden = false;
    const proven = state.skills.filter((s) => forSkill(s).some((e) => e.level !== "stated")).length;
    host.innerHTML = `
      <div class="xm-proofs-head">
        <h3>${esc(t("Nachweise zu deinen Skills"))}</h3>
        <span class="xm-count" aria-label="${esc(t("{n} von {max} Skills belegt").replace("{n}", proven).replace("{max}", state.skills.length))}">${proven}<small>/${state.skills.length}</small></span>
      </div>
      <p class="xm-step-hint">${esc(t("Zeig, woher du etwas kannst: Studium, Ausbildung, Job, Projekte, Kurse oder selbst gelernt. Mit Link oder eigenem Xyntal-Projekt wirkt dein Profil vertrauenswürdiger und zählt im Matching mehr."))}</p>
      <ul class="xm-proof-legend" aria-label="${esc(t("Stufen"))}">
        <li>${X.proofBadge("stated")}<span>${esc(t("nur Text"))}</span></li>
        <li>${X.proofBadge("linked")}<span>${esc(t("Link, den jeder öffnen kann"))}</span></li>
        <li>${X.proofBadge("xyntal")}<span>${esc(t("eigenes Projekt in einem Xyntal-Arbeitsbereich"))}</span></li>
      </ul>
      <ul class="xm-proof-skills">${state.skills.map(skillRow).join("")}</ul>
      <p class="xm-status${state.msgKind ? " " + state.msgKind : ""}" role="status" data-proof-status>${esc(state.msg)}</p>`;
    if (keep) host.querySelector(`[data-focus-key="${CSS.escape(keep)}"]`)?.focus();
  }

  function skillRow(skill) {
    const items = forSkill(skill);
    const open = state.open === skill;
    const id = idOf(skill);
    const level = items.length ? X.proofLevelOf(items) : "";
    return `<li class="xm-proof-skill" data-skill-row="${esc(skill)}"${open ? ' data-open="1"' : ""}>
      <button type="button" class="xm-proof-toggle" aria-expanded="${open}" aria-controls="${id}" data-toggle="${esc(skill)}" data-focus-key="toggle:${esc(skill)}">
        <span class="xm-proof-skill-name" data-no-i18n>${esc(X.tagLabel("skills", skill))}</span>
        ${level ? X.proofBadge(level) : `<span class="xm-lvl xm-lvl-none">${esc(t("Noch kein Nachweis"))}</span>`}
        <span class="xm-proof-n">${items.length ? esc(items.length === 1 ? t("1 Nachweis") : t("{n} Nachweise").replace("{n}", items.length)) : ""}</span>
        <span class="xm-proof-chev" aria-hidden="true"></span>
      </button>
      <div class="xm-proof-body" id="${id}"${open ? "" : " hidden"}>
        ${items.length ? `<ul class="xm-proof-list">${items.map((e) => itemRow(skill, e)).join("")}</ul>` : ""}
        ${state.edit && state.edit.skill === skill ? formHtml(skill) : items.length < PER_SKILL && state.evidence.length < TOTAL
          ? `<button type="button" class="btn btn-small btn-ghost xm-proof-new" data-new="${esc(skill)}" data-focus-key="new:${esc(skill)}"><span aria-hidden="true">+</span> ${esc(t("Nachweis hinzufügen"))}</button>`
          : `<p class="hint">${esc(t("Maximum erreicht – entferne erst einen Nachweis."))}</p>`}
      </div>
    </li>`;
  }

  function itemRow(skill, e) {
    const i = state.evidence.indexOf(e);
    const editing = state.edit && state.edit.index === i;
    return `<li class="xm-proof${editing ? " xm-proof-editing" : ""}">${X.proofItemHtml(e)}
      <span class="xm-proof-actions">
        <button type="button" class="xm-more" data-edit="${i}" data-focus-key="edit:${i}">${esc(t("Bearbeiten"))}</button>
        <button type="button" class="xm-more xm-danger" data-delete="${i}" data-focus-key="del:${i}">${esc(t("Entfernen"))}</button>
      </span></li>`;
  }

  const PLACEHOLDER = {
    degree: "z. B. B.Sc. Informatik", apprenticeship: "z. B. Fachinformatiker:in Anwendungsentwicklung", job: "z. B. Frontend-Entwickler:in",
    project: "z. B. Shop-App mit React", course: "z. B. AWS Solutions Architect", self: "z. B. Tutorials und eigene Apps",
  };
  const ISSUER = { degree: "Hochschule", apprenticeship: "Betrieb / Kammer", job: "Firma", project: "Kunde oder Team (optional)", course: "Anbieter", self: "Womit gelernt (optional)" };

  function formHtml(skill) {
    const e = state.edit.index === null ? { kind: state.edit.kind || "degree" } : state.evidence[state.edit.index];
    const kind = state.edit.kind || e.kind;
    const f = (name) => esc(state.edit.draft?.[name] ?? e[name] ?? "");
    const year = new Date().getFullYear() + 1;
    return `<div class="xm-proof-form" role="group" aria-label="${esc(t("Nachweis für {skill}").replace("{skill}", X.tagLabel("skills", skill)))}" data-proof-form>
      <div class="xm-proof-kinds" role="radiogroup" aria-label="${esc(t("Art des Nachweises"))}">${X.PROOF_KINDS.map(([v, l]) =>
        `<button type="button" class="xm-chip" role="radio" aria-checked="${kind === v}" tabindex="${kind === v ? 0 : -1}" data-kind="${v}" data-focus-key="kind:${v}">${esc(t(l))}</button>`).join("")}</div>
      <label class="xm-proof-field xm-proof-wide"><span>${esc(t("Titel"))} <span class="xm-req" aria-hidden="true">*</span></span>
        <input name="title" maxlength="120" required value="${f("title")}" placeholder="${esc(t(PLACEHOLDER[kind]))}" data-focus-key="f:title"></label>
      <label class="xm-proof-field xm-proof-wide">${esc(t(ISSUER[kind]))}
        <input name="issuer" maxlength="120" value="${f("issuer")}" data-focus-key="f:issuer"></label>
      <label class="xm-proof-field">${esc(t(kind === "self" ? "Seit (Jahr)" : "Von (Jahr)"))}
        <input name="startYear" type="number" inputmode="numeric" min="1950" max="${year}" value="${f("startYear")}" data-focus-key="f:startYear"></label>
      ${kind === "self" ? "" : `<label class="xm-proof-field">${esc(t("Bis (Jahr, leer = läuft noch)"))}
        <input name="endYear" type="number" inputmode="numeric" min="1950" max="${year}" value="${f("endYear")}" data-focus-key="f:endYear"></label>`}
      <label class="xm-proof-field xm-proof-wide">${esc(t("Link (optional)"))}
        <input name="url" type="url" inputmode="url" maxlength="500" placeholder="https://" value="${f("url")}" data-focus-key="f:url">
        <small>${esc(t("Zeugnis, Zertifikat-Prüfseite, GitHub, Portfolio, LinkedIn … Nur https-Links."))}</small></label>
      ${kind === "project" ? `<label class="xm-proof-field xm-proof-wide">${esc(t("Xyntal-Projekt (optional)"))}
        <select name="projectId" data-focus-key="f:projectId"><option value="">${esc(t("Kein Xyntal-Projekt"))}</option>${state.projects.map((p) =>
          `<option value="${esc(p.id)}"${(state.edit.draft?.projectId ?? e.projectId) === p.id ? " selected" : ""}>${esc(p.name)} · ${esc(p.workspaceName)}</option>`).join("")}</select>
        <small>${esc(state.projects.length ? t("Mit einem eigenen Xyntal-Projekt gilt der Nachweis als „Auf Xyntal bestätigt“.") : t("Du hast noch kein Projekt in einem Xyntal-Arbeitsbereich."))}</small></label>` : ""}
      <label class="xm-proof-field xm-proof-wide">${esc(t("Kurz dazu (optional)"))}
        <input name="note" maxlength="280" value="${f("note")}" data-focus-key="f:note"></label>
      <div class="xm-row xm-proof-wide">
        <button type="button" class="btn btn-small" data-save-proof data-focus-key="save"${state.busy ? " disabled" : ""}>${esc(t("Nachweis speichern"))}</button>
        <button type="button" class="btn btn-small btn-ghost" data-cancel data-focus-key="cancel">${esc(t("Abbrechen"))}</button>
      </div>
    </div>`;
  }

  // Eingaben merken, damit ein Neuzeichnen (Art wechseln, Sprache) nichts verliert
  function readDraft() {
    const form = host.querySelector("[data-proof-form]");
    if (!form || !state.edit) return;
    const draft = {};
    for (const el of form.querySelectorAll("input, select")) draft[el.name] = el.value;
    state.edit.draft = draft;
  }

  function validate(d) {
    const title = (d.title || "").trim();
    if (!title) return ["title", t("Bitte gib einen Titel an.")];
    const max = new Date().getFullYear() + 1;
    for (const k of ["startYear", "endYear"]) {
      const v = (d[k] || "").trim();
      if (v && (!/^\d{4}$/.test(v) || +v < 1950 || +v > max)) return [k, t("Bitte gib ein Jahr zwischen 1950 und {max} an.").replace("{max}", max)];
    }
    if (d.startYear && d.endYear && +d.endYear < +d.startYear) return ["endYear", t("Das Ende liegt vor dem Anfang.")];
    const url = (d.url || "").trim();
    if (url) {
      let ok = false;
      try { const u = new URL(url); ok = u.protocol === "https:" && u.hostname.includes(".") && !u.username && !u.password; } catch { /* ungültig */ }
      if (!ok) return ["url", t("Der Link muss mit https:// beginnen und zu einer öffentlichen Seite führen.")];
    }
    return null;
  }

  const toPayload = (e) => ({
    skill: e.skill, kind: e.kind, title: e.title, issuer: e.issuer || "", url: e.url || "", note: e.note || "",
    startYear: e.startYear ? Number(e.startYear) : null, endYear: e.endYear ? Number(e.endYear) : null, projectId: e.projectId || null,
  });

  async function save(next, okText, focusKey) {
    state.busy = true;
    try {
      const { evidence } = await X.api("PUT", "/profile/skill-evidence", { evidence: next.map(toPayload) });
      state.evidence = evidence || [];
      state.edit = null;
      state.msg = okText;
      state.msgKind = "ok";
    } catch (err) {
      state.msg = (err && err.message) || t("Das hat nicht geklappt. Versuch es gleich noch einmal.");
      state.msgKind = "error";
    } finally {
      state.busy = false;
      render();
      host.querySelector(`[data-focus-key="${CSS.escape(focusKey)}"]`)?.focus();
    }
  }

  host.addEventListener("click", (ev) => {
    const b = ev.target.closest("button");
    if (!b || state.busy) return;
    const skill = b.closest("[data-skill-row]")?.dataset.skillRow;
    if (b.dataset.toggle !== undefined) {
      state.open = state.open === skill ? "" : skill;
      if (state.edit && state.edit.skill !== state.open) state.edit = null;
      state.msg = "";
      render();
      host.querySelector(`[data-focus-key="toggle:${CSS.escape(skill)}"]`)?.focus();
    } else if (b.dataset.new !== undefined) {
      state.edit = { skill, index: null, kind: "degree", draft: null };
      state.msg = "";
      render();
      host.querySelector('[data-focus-key="kind:degree"]')?.focus();
    } else if (b.dataset.edit !== undefined) {
      const i = Number(b.dataset.edit);
      state.edit = { skill, index: i, kind: state.evidence[i].kind, draft: null };
      state.msg = "";
      render();
      host.querySelector('[data-focus-key="f:title"]')?.focus();
    } else if (b.dataset.kind) {
      readDraft();
      state.edit.kind = b.dataset.kind;
      render();
      host.querySelector(`[data-focus-key="kind:${b.dataset.kind}"]`)?.focus();
    } else if (b.dataset.cancel !== undefined) {
      state.edit = null;
      render();
      host.querySelector(`[data-focus-key="new:${CSS.escape(skill)}"], [data-focus-key="toggle:${CSS.escape(skill)}"]`)?.focus();
    } else if (b.dataset.delete !== undefined) {
      const i = Number(b.dataset.delete);
      const e = state.evidence[i];
      if (!confirm(t("Nachweis „{title}“ entfernen?").replace("{title}", e.title))) return;
      save(state.evidence.filter((_, j) => j !== i), t("Nachweis entfernt."), `toggle:${skill}`);
    } else if (b.dataset.saveProof !== undefined) {
      readDraft();
      const d = state.edit.draft;
      const bad = validate(d);
      if (bad) {
        state.msg = bad[1];
        state.msgKind = "error";
        render();
        const input = host.querySelector(`[data-focus-key="f:${bad[0]}"]`);
        if (input) { input.setAttribute("aria-invalid", "true"); input.focus(); }
        return;
      }
      const item = {
        skill, kind: state.edit.kind, title: d.title.trim(), issuer: (d.issuer || "").trim(), url: (d.url || "").trim(), note: (d.note || "").trim(),
        startYear: d.startYear || null, endYear: state.edit.kind === "self" ? null : d.endYear || null,
        projectId: state.edit.kind === "project" ? d.projectId || null : null,
      };
      const next = state.evidence.slice();
      if (state.edit.index === null) next.push(item);
      else next[state.edit.index] = item;
      save(next, t("Nachweis gespeichert."), `new:${skill}`);
    }
  });

  // Pfeiltasten in der Auswahl der Art (wie bei den anderen Auswahl-Chips)
  host.addEventListener("keydown", (ev) => {
    const b = ev.target.closest("[data-kind]");
    if (b && ["ArrowRight", "ArrowDown", "ArrowLeft", "ArrowUp"].includes(ev.key)) {
      ev.preventDefault();
      const all = [...b.parentElement.children];
      const next = all[(all.indexOf(b) + (ev.key === "ArrowRight" || ev.key === "ArrowDown" ? 1 : all.length - 1)) % all.length];
      next.click();
      return;
    }
    // Enter im Formular speichert den Nachweis, nicht das ganze Matching-Formular
    if (ev.key === "Enter" && ev.target.matches("[data-proof-form] input")) {
      ev.preventDefault();
      host.querySelector("[data-save-proof]")?.click();
    }
  });

  document.addEventListener("xyntal:lang", () => { readDraft(); render(); });
})();
