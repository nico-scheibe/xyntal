// /claude-verbinden – Claude (Claude Code, claude.ai, Claude Desktop) fragt über den
// Xyntal-Konnektor nach Zugriff auf deine Dateien. Der App-Server schickt den Browser mit
// #<id> hierher; mit deinem eingeloggten Konto gibst du frei, der Server stellt Claude
// daraufhin ein Token nur für Xyntal-Dateien aus (server/src/connector/oauth.ts) und
// diese Seite leitet zurück zu Claude. Ohne #<id> zeigt die Seite, wie man verbindet.
const API = (window.XYNTAL_CONFIG && window.XYNTAL_CONFIG.appApiUrl) || "https://api.xyntal.de";
const KEY = "xyntal-claude-grant";
const card = document.getElementById("grant");
const status = document.getElementById("status");
const allowBtn = document.getElementById("grant-allow");
const denyBtn = document.getElementById("grant-deny");
const codeForm = document.getElementById("grant-code");
let grantId = "";

function show(step) {
  for (const el of card.querySelectorAll(".pair-step")) el.hidden = el.dataset.step !== step;
  setStatus(status, "");
}

function gone(title, text) {
  try { sessionStorage.removeItem(KEY); } catch {}
  if (title) document.getElementById("grant-gone-title").textContent = title;
  if (text) document.getElementById("grant-gone-text").textContent = text;
  show("gone");
}

async function call(method, path, body) {
  const res = await fetch(API + path, {
    method,
    headers: body ? { "content-type": "application/json" } : {},
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, data: json.data, error: json.error || {} };
}

function goBack(url, title, text) {
  try { sessionStorage.removeItem(KEY); } catch {}
  document.getElementById("grant-done-title").textContent = title;
  document.getElementById("grant-done-text").textContent = text;
  show("done");
  // Zurück zu Claude (localhost bei Claude Code, sonst claude.ai) – die Adresse kommt vom Server.
  setTimeout(() => location.replace(url), 600);
}

async function approve(code) {
  const { data: { session } } = await sb.auth.getSession();
  if (!session) return location.replace("login?next=claude-verbinden");
  allowBtn.disabled = denyBtn.disabled = true;
  const r = await call("POST", `/oauth/requests/${encodeURIComponent(grantId)}/approve`, {
    accessToken: session.access_token, code: code || "",
  }).catch(() => null);
  allowBtn.disabled = denyBtn.disabled = false;
  if (!r) return setStatus(status, "Der Xyntal-Server ist gerade nicht erreichbar. Versuch es gleich noch einmal.", "error");
  if (r.ok && r.data && r.data.redirectUrl) return goBack(r.data.redirectUrl, "Freigegeben", "Es geht zurück zu Claude …");
  switch (r.error.code) {
    case "PAIR_EXPIRED":
      return gone();
    case "TWOFA_REQUIRED":
      show("code");
      return codeForm.elements.code.focus();
    case "TWOFA_INVALID":
      show("code");
      return setStatus(status, "Dieser Code stimmt nicht. Versuch es noch einmal.", "error");
    case "SUPABASE_MFA_REQUIRED":
      return mfaRedirect();
    case "ACCOUNT_BANNED":
      return gone("Konto gesperrt", "Dieses Konto ist gesperrt und kann Claude keinen Zugriff geben.");
    case "BIRTHDATE_REQUIRED":
      return gone("Erst die App einrichten", "Melde dich einmal in der Xyntal-App an und starte die Verbindung in Claude danach noch einmal.");
    default:
      return setStatus(status, r.error.message || "Das hat nicht geklappt. Versuch es gleich noch einmal.", "error");
  }
}

allowBtn.addEventListener("click", () => approve(""));

codeForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const code = (codeForm.elements.code.value || "").replace(/\s/g, "");
  if (code.length < 6) return setStatus(status, "Bitte gib den 6-stelligen Code ein.", "error");
  approve(code);
});

denyBtn.addEventListener("click", async () => {
  const r = await call("POST", `/oauth/requests/${encodeURIComponent(grantId)}/deny`).catch(() => null);
  if (r && r.ok && r.data && r.data.redirectUrl) return goBack(r.data.redirectUrl, "Abgelehnt", "Claude bekommt keinen Zugriff. Es geht zurück …");
  gone("Abgelehnt", "Claude bekommt keinen Zugriff. Du kannst diese Seite schließen.");
});

(async () => {
  // Die ID steht im Link (#…). Für den Umweg über den Login merken wir sie uns.
  const fromLink = location.hash.slice(1);
  if (fromLink) {
    try { sessionStorage.setItem(KEY, fromLink); } catch {}
    history.replaceState(null, "", location.pathname);
  }
  try { grantId = fromLink || sessionStorage.getItem(KEY) || ""; } catch { grantId = fromLink; }
  if (!/^[A-Za-z0-9_-]{16,64}$/.test(grantId)) return show("howto");
  if (!sb) return setStatus(status, "Die Anmeldung ist gerade nicht erreichbar.", "error");
  const { data: { session } } = await sb.auth.getSession();
  if (!session) return location.replace("login?next=claude-verbinden");
  if (await mfaPending()) return mfaRedirect();

  const r = await call("GET", `/oauth/requests/${encodeURIComponent(grantId)}`).catch(() => null);
  if (!r) return setStatus(status, "Der Xyntal-Server ist gerade nicht erreichbar. Versuch es gleich noch einmal.", "error");
  if (!r.ok) return gone();
  document.getElementById("grant-client").textContent = r.data.clientName || "Claude";
  document.getElementById("grant-email").textContent = session.user.email || "";
  const target = document.getElementById("grant-target");
  const host = String(r.data.redirectHost || "");
  if (r.data.local) {
    target.textContent = "Danach geht es zurück zu Claude auf diesem Computer.";
  } else {
    target.append("Danach geht es weiter zu ", Object.assign(document.createElement("b"), { textContent: host }), ".");
    // claude.ai / claude.com sind Claude; jede andere Adresse bekommt einen deutlichen Hinweis.
    document.getElementById("grant-alert").hidden = /(^|\.)claude\.(ai|com)$/i.test(host);
  }
  show("consent");
})();
