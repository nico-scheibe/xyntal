// Profil · Persönliche Angaben: Vor- und Nachname, Telefon, Adresse (public.member_personal, nur für das
// Mitglied selbst) und das Geburtsdatum (über get_my_personal; fehlt es, einmalig eintragbar über set_my_birthdate). Migration:
// supabase/migrations/20261211120000_persoenliche_angaben.sql. Nutzt sb, unwrap, esc, fillForm, submitWith,
// setStatus aus app.js und setTile aus pages/profil.js.
(() => {
  const form = document.getElementById("personal");
  if (!form || typeof sb === "undefined") return;
  const status = form.querySelector(".form-status");
  const birth = form.querySelector("[data-pp-birth]");
  const birthShow = form.querySelector("[data-pp-birth-show]");
  const birthEdit = form.querySelector("[data-pp-birth-edit]");
  const FIELDS = ["first_name", "last_name", "phone", "street", "house_number", "address_extra", "postal_code", "city", "country"];
  let loaded = false;
  let busy = false;

  function age(iso) {
    const d = new Date(iso + "T00:00:00");
    const now = new Date();
    let a = now.getFullYear() - d.getFullYear();
    if (now.getMonth() < d.getMonth() || (now.getMonth() === d.getMonth() && now.getDate() < d.getDate())) a--;
    return a;
  }
  // Ohne Datum: Eingabefeld statt Anzeige (wird mit „Angaben speichern“ einmalig über set_my_birthdate gesetzt)
  function renderBirth(iso) {
    birthShow.hidden = !iso;
    birthEdit.hidden = !!iso;
    if (!iso) {
      if (typeof birthdateLimit === "function") form.elements.birthdate.max = birthdateLimit();
      return;
    }
    form.elements.birthdate.value = "";
    const nice = new Date(iso + "T00:00:00").toLocaleDateString(document.documentElement.lang === "en" ? "en-GB" : "de-DE", { day: "2-digit", month: "2-digit", year: "numeric" });
    birth.innerHTML = `<b data-no-i18n>${esc(nice)}</b> <span class="pp-age">· ${esc(String(age(iso)))} <span>Jahre</span></span>`;
  }
  // Kachel in der Übersicht
  function renderTile(d) {
    if (typeof setTile !== "function") return;
    const missing = !d.first_name || !d.last_name ? "Name fehlt" : !d.street || !d.postal_code || !d.city ? "Adresse fehlt" : "";
    setTile("persoenlich", missing || "Vollständig", missing ? "open" : "ok");
  }

  async function load({ quiet = false } = {}) {
    if (busy) return;
    busy = true;
    try {
      const res = await sb.rpc("get_my_personal");
      if (typeof rpcMissing === "function" && rpcMissing(res)) throw new Error("Persönliche Angaben sind gleich verfügbar. Bitte versuch es später noch einmal.");
      const d = unwrap(res) || {};
      const values = Object.fromEntries(FIELDS.map((k) => [k, d[k] || ""]));
      fillForm(form, values);
      renderBirth(d.birthdate || null);
      renderTile(values);
      loaded = true;
    } catch (err) {
      if (!quiet) {
        birth.textContent = "–";
        setStatus(status, (err && err.message) || "Deine Angaben ließen sich nicht laden.", "error");
      }
    } finally {
      busy = false;
    }
  }

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    submitWith(form, status, async (data) => {
      const day = birthEdit.hidden ? "" : data.birthdate || "";
      const problem = day && typeof birthdateProblem === "function" ? birthdateProblem(day) : "";
      if (problem) { form.elements.birthdate.focus(); throw new Error(problem); }
      const { data: auth } = await sb.auth.getUser();
      if (!auth || !auth.user) throw new Error("Bitte melde dich erneut an.");
      const row = { user_id: auth.user.id };
      for (const k of FIELDS) row[k] = data[k] || "";
      unwrap(await sb.from("member_personal").upsert(row, { onConflict: "user_id" }));
      renderTile(row);
      if (day) {
        unwrap(await sb.rpc("set_my_birthdate", { p_birthdate: day }));
        renderBirth(day);
        if (typeof birthdateSaved === "function") await birthdateSaved(day);
      }
      setStatus(status, "Gespeichert.", "ok");
    });
  });

  // Erst beim Öffnen der Registerkarte laden (profil.js ruft das auf); still im Hintergrund nur für die Kachel.
  window.openPersonalTab = () => { if (!loaded) load(); };
  window.showPersonalBirth = (iso) => { if (loaded) renderBirth(iso); };
  setTimeout(() => { if (!loaded) load({ quiet: true }); }, 1200);
})();
