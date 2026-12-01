// /arbeitsstil – der Arbeitsstil-Test der Xyntal-App auf der Website: 28 Blöcke mit je vier
// Aussagen, pro Block eine Rangfolge von 1 (passt am meisten) bis 4 (passt am wenigsten).
// Ausgewertet und gespeichert wird auf dem App-Server (POST /profile/assessment); das Ergebnis
// gilt auch in der App. Die Rang-Logik steht in arbeitsstil-rang.js.
(() => {
  const X = window.XyntalApp;
  const box = document.getElementById("test");
  const R = window.XyntalArbeitsstil;
  const { esc, t } = X;
  // Neuer Schlüssel: Entwürfe aus der Zeit von „am meisten / am wenigsten“ werden nicht mehr gelesen
  const KEY = "xyntal-arbeitsstil-rang";
  let blocks = [], answers = [], index = 0, status = null, userId = "", sending = false, instruction = "";

  const fmtDate = (iso) => new Date(iso).toLocaleDateString(document.documentElement.lang === "en" ? "en-GB" : "de-DE", { day: "numeric", month: "long", year: "numeric" });
  const typeName = (k) => t(X.WORK_TYPES[k] || k);
  // Zwischenstand im Tab merken, damit ein Neuladen nichts kostet
  const saveDraft = () => { try { sessionStorage.setItem(KEY, JSON.stringify({ userId, index, answers })); } catch { /* egal */ } };
  const loadDraft = () => {
    try {
      const d = JSON.parse(sessionStorage.getItem(KEY) || "null");
      if (d && d.userId === userId && R.isDraft(d.answers, blocks.length)) { answers = d.answers; index = Math.min(Math.max(Number.isInteger(d.index) ? d.index : 0, 0), blocks.length - 1); }
    } catch { /* neu anfangen */ }
  };
  const clearDraft = () => { try { sessionStorage.removeItem(KEY); } catch { /* egal */ } };

  function showError(text) {
    box.innerHTML = `<p class="xm-status error">${esc(text)}</p>
      <div class="xm-row"><button class="btn btn-small btn-ghost" type="button" data-retry>${esc(t("Neu laden"))}</button><a class="btn btn-small btn-ghost" href="profil#matching">${esc(t("Zurück zum Profil"))}</a></div>`;
    box.querySelector("[data-retry]").addEventListener("click", load);
  }

  async function load() {
    const me = await currentMember();
    if (!me) { location.replace("login?next=arbeitsstil"); return; }
    try { sessionStorage.removeItem("xyntal-arbeitsstil"); } catch { /* egal */ }  // Entwurf im alten Format
    try {
      const s = await X.session();
      userId = s.userId;
      const data = await X.api("GET", "/profile/assessment");
      // Ohne vollständigen Fragebogen (28 Blöcke zu je vier Aussagen) gibt es nichts auszufüllen
      if (!R.isQuestionnaire(data?.questionnaire)) { blocks = []; return showError(t("Der Test konnte gerade nicht geladen werden. Versuch es gleich noch einmal.")); }
      blocks = data.questionnaire;
      status = data.status;
      instruction = typeof data.instruction === "string" ? data.instruction : "";
      if (answers.length !== blocks.length) answers = blocks.map(R.emptyRanks);
      loadDraft();
      if (status && !canRetake()) return showResult(false);
      if (status && !answers.some(R.hasAny)) return showResult(true);
      renderBlock();
    } catch (err) {
      showError(err.message || t("Das hat nicht geklappt. Versuch es gleich noch einmal."));
    }
  }
  const canRetake = () => !status || Date.parse(status.nextAvailableAt) <= Date.now();

  function renderBlock(focus) {
    const block = blocks[index];
    const ranks = answers[index];
    const last = index === blocks.length - 1;
    const done = R.isComplete(ranks);
    const open = R.missingRanks(ranks);
    box.innerHTML = `
      <div class="xm-progress">
        <div class="xm-progress-head"><span>${esc(t("Block"))} <span data-no-i18n>${index + 1}</span> ${esc(t("von"))} <span data-no-i18n>${blocks.length}</span></span><span data-no-i18n>${Math.round((index / blocks.length) * 100)} %</span></div>
        <span class="xm-bar"><i style="width:${Math.max(2, (index / blocks.length) * 100)}%"></i></span>
      </div>
      <fieldset class="xm-block">
        ${instruction ? `<legend data-no-i18n>${esc(instruction)}</legend>` : `<legend>${esc(t("Bring die vier Aussagen in eine Reihenfolge: 1 passt am meisten zu dir, 4 am wenigsten. Jede Zahl einmal."))}</legend>`}
        ${block.statements.map((text, i) => `
          <div class="xm-stmt ${ranks[i] >= 1 ? "xm-ranked" : ""}">
            <p id="stmt-${i}" data-no-i18n>${esc(text)}</p>
            <div class="xm-ranks" role="radiogroup" aria-labelledby="stmt-${i}" data-no-i18n>
              ${[1, 2, 3, 4].map((r) => `<label class="xm-rank"><input type="radio" name="rank-${i}" value="${r}" ${ranks[i] === r ? "checked" : ""} ${sending ? "disabled" : ""} aria-label="${esc(t("Rang"))} ${r} ${esc(t("für:"))} ${esc(text)}"><span aria-hidden="true">${r}</span></label>`).join("")}
            </div>
          </div>`).join("")}
      </fieldset>
      <p class="xm-status" data-status role="status">${done ? "" : open.length === 4 ? esc(t("Gib jeder Aussage eine Zahl von 1 bis 4.")) : `${esc(t("Diese Zahlen fehlen noch:"))} <span data-no-i18n>${open.join(", ")}</span>`}</p>
      <div class="xm-row">
        <button class="btn btn-small btn-ghost" type="button" data-back ${index === 0 || sending ? "disabled" : ""}>${esc(t("Zurück"))}</button>
        <button class="btn btn-small" type="button" data-next ${done && !sending ? "" : "disabled"}>${esc(t(sending ? "Wird gespeichert …" : last ? "Fertig" : "Weiter"))}</button>
      </div>`;
    if (focus) box.querySelector(`input[name="rank-${focus.statement}"][value="${focus.rank}"]`)?.focus({ preventScroll: true });
  }

  // Maus und Finger: Ein Klick setzt den Rang, ein Klick auf den schon gewählten nimmt ihn wieder
  // weg (dabei gibt es kein „change“, deshalb „click“).
  // Tastatur: Die Pfeiltasten verschieben nur den Fokus in der Vierergruppe – sonst würde der
  // Browser sofort Ränge setzen und dabei mit anderen Aussagen tauschen. Leertaste oder Enter
  // setzt den Rang des fokussierten Knopfs oder nimmt ihn weg; der Fokus bleibt auf dem Knopf.
  const rankInput = (e) => {
    const input = e.target.closest?.('input[type=radio][name^="rank-"]');
    return input && box.contains(input) ? input : null;
  };
  function pickRank(input) {
    if (sending) return;
    const statement = Number(input.name.slice(5)), rank = Number(input.value);
    answers[index] = R.setRank(answers[index], statement, rank);
    saveDraft();
    renderBlock({ statement, rank });
  }
  const isPickKey = (e) => e.key === " " || e.key === "Spacebar" || e.key === "Enter";
  box.addEventListener("click", (e) => { const input = rankInput(e); if (input) pickRank(input); });
  box.addEventListener("keydown", (e) => {
    const input = rankInput(e);
    if (!input || e.altKey || e.ctrlKey || e.metaKey) return;
    const target = R.arrowTarget(Number(input.value), e.key);
    if (target) { e.preventDefault(); box.querySelector(`input[name="${input.name}"][value="${target}"]`)?.focus(); }
    else if (isPickKey(e)) { e.preventDefault(); if (!e.repeat) pickRank(input); }
  });
  // Die Leertaste löst beim Loslassen sonst noch einen Klick aus – der Rang wäre gleich wieder weg
  box.addEventListener("keyup", (e) => { if (rankInput(e) && isPickKey(e)) e.preventDefault(); });
  box.addEventListener("click", (e) => {
    if (e.target.closest("[data-back]") && index > 0) { index--; saveDraft(); renderBlock(); box.scrollIntoView({ block: "start" }); }
    else if (e.target.closest("[data-next]")) {
      if (!R.isComplete(answers[index])) return;
      if (index < blocks.length - 1) { index++; saveDraft(); renderBlock(); box.querySelector("input")?.focus({ preventScroll: true }); box.scrollIntoView({ block: "start" }); }
      else submit();
    } else if (e.target.closest("[data-start]")) { answers = blocks.map(R.emptyRanks); index = 0; renderBlock(); }
  });

  async function submit() {
    const open = answers.findIndex((ranks) => !R.isComplete(ranks));
    if (open >= 0) { index = open; renderBlock(); return; }
    sending = true;
    renderBlock();
    try {
      const res = await X.api("POST", "/profile/assessment", R.toBody(answers));
      status = res.status;
      clearDraft();
      showResult(false, true);
      box.scrollIntoView({ block: "start" });
    } catch (err) {
      sending = false;
      renderBlock();
      const el = box.querySelector("[data-status]");
      el.className = "xm-status error";
      el.textContent = err.message || t("Das hat nicht geklappt. Versuch es gleich noch einmal.");
    } finally { sending = false; }
  }

  function showResult(retake, fresh = false) {
    const st = status;
    box.innerHTML = `
      ${fresh ? `<p class="xm-status ok">${esc(t("Gespeichert. Dein Arbeitsstil fließt ab sofort in deine Passung ein – auf der Website und in der App."))}</p>` : ""}
      <h2>${esc(t("Dein Arbeitsstil:"))} ${esc(typeName(st.primaryType))} · ${esc(typeName(st.secondaryType))}</h2>
      <div class="xm-style-bars">${X.WORK_DIMS.map(([k, label]) => `
        <div class="xm-style-bar"><span>${esc(t(label))}</span><span class="xm-bar"><i style="width:${Math.max(3, st.scores[k])}%"></i></span><b data-no-i18n>${esc(st.scores[k])}</b></div>`).join("")}</div>
      <p class="hint">${esc(t("Gemacht am"))} <span data-no-i18n>${esc(fmtDate(st.completedAt))}</span>. ${retake ? "" : `${esc(t("Wiederholen möglich ab"))} <span data-no-i18n>${esc(fmtDate(st.nextAvailableAt))}</span>.`}</p>
      <div class="xm-row">
        <a class="btn btn-small" href="fuer-dich">${esc(t("Meine Vorschläge ansehen"))}</a>
        <a class="btn btn-small btn-ghost" href="profil#matching">${esc(t("Zurück zum Profil"))}</a>
        ${retake ? `<button class="btn btn-small btn-ghost" type="button" data-start>${esc(t("Test wiederholen"))}</button>` : ""}
      </div>`;
  }

  // Sprache gewechselt: Aussagen und Anleitung in der neuen Sprache holen, Antworten bleiben
  document.addEventListener("xyntal:lang", async () => {
    if (!blocks.length) return;
    try {
      const data = await X.api("GET", "/profile/assessment");
      if (R.isQuestionnaire(data?.questionnaire)) blocks = data.questionnaire;
      if (typeof data?.instruction === "string") instruction = data.instruction;
    } catch { /* alte Texte behalten */ }
    if (box.querySelector(".xm-block")) renderBlock();
    else if (status) showResult(canRetake());
  });

  setTimeout(load, 300);  // wie im Profil: frisch bestätigte Sitzungen brauchen einen Moment
})();
