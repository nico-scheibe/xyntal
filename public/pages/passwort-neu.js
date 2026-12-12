const form = document.getElementById("reset");
const status = document.getElementById("status");

// Der Link aus der E-Mail meldet dich automatisch an; ohne gültigen Link geht es hier nicht weiter
setTimeout(async () => {
  const { data: { session } } = await sb.auth.getSession();
  if (!session) {
    setStatus(status, "Dieser Link ist ungültig oder abgelaufen. Fordere auf der Login-Seite einen neuen an.", "error");
    form.querySelector("button").disabled = true;
  }
}, 800);

// Passwort-Stärke und Anforderungen (password-rules.js); die Regeln setzt Supabase auch durch
let accountEmail = "";
sb.auth.getUser().then(({ data }) => { accountEmail = data?.user?.email || ""; pwRules.update(); }).catch(() => {});
const pwRules = window.XyntalPassword
  ? window.XyntalPassword.attach(form.elements.password, document.getElementById("pw-strength"), { email: () => accountEmail })
  : { shout() {}, update() {} };

form.addEventListener("submit", (e) => {
  e.preventDefault();
  submitWith(form, status, async (data) => {
    if (window.XyntalPassword && !window.XyntalPassword.allMet(data.password, accountEmail)) {
      pwRules.shout();
      throw new Error("Dein Passwort erfüllt noch nicht alle Anforderungen.");
    }
    if (data.password.length < 10) throw new Error("Dein Passwort braucht mindestens 10 Zeichen.");
    unwrap(await sb.auth.updateUser({ password: data.password }));
    setStatus(status, "Gespeichert! Du wirst zu deinem Profil weitergeleitet …", "ok");
    setTimeout(() => (location.href = "profil"), 1200);
  });
});
