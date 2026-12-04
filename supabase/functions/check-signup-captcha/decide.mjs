// Entscheidung des Hooks „before user created“: Darf dieses Konto angelegt werden?
// Reine Logik ohne Deno-Abhängigkeit, damit sie sich aus Node testen lässt (tests/signup-captcha.cjs).
// index.ts prüft vorher die Signatur und übersetzt das Ergebnis in die Hook-Antwort.

export const SITEVERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";
// Fester Marker „captcha_failed“: Die Website erkennt die Ablehnung am Text, nicht am HTTP-Status
// (welcher Status beim Browser ankommt, garantiert GoTrue nicht).
export const REJECT_MESSAGE = "captcha_failed: Security check failed. Please try again.";
export const EXPECTED_ACTION = "signup";
const MAX_TOKEN_LENGTH = 2048;
// Der Hook hat insgesamt 5 s, den Kaltstart der Function eingerechnet; Cloudflare bekommt davon höchstens 3.
const VERIFY_TIMEOUT_MS = 3000;

const allow = (reason) => ({ allow: true, reason });
const reject = (reason) => ({ allow: false, reason });
const isSet = (value) => value !== undefined && value !== null && value !== "";

// Anmeldungen über diese Anbieter laufen ohne Formular von uns und damit ohne Token.
// Die Liste entspricht den in docker-compose.xyntal.yml eingerichteten Anbietern.
const OAUTH_PROVIDERS = new Set(["google", "apple", "linkedin_oidc", "discord"]);

/**
 * Wie wird dieses Konto behandelt?
 *   "check"  – Selbst-Registrierung per E-Mail oder Telefon: Token prüfen.
 *   "allow"  – bekannter OAuth-Anbieter oder schon bestätigtes Konto: ohne Token durchlassen.
 *   "reject" – Anbieter fehlt, ist leer oder unbekannt: ablehnen. Bewusst so herum: Was wir nicht
 *              kennen, kommt nicht ungeprüft durch (SSO, anonym, künftige Wege).
 * @param {any} user
 * @returns {"check" | "allow" | "reject"}
 */
export function signupKind(user) {
  const provider = user?.app_metadata?.provider;
  if (typeof provider === "string" && OAUTH_PROVIDERS.has(provider)) return "allow";
  if (provider !== "email" && provider !== "phone") return "reject";
  // Schon bestätigt: Eine Selbst-Registrierung ist beim Anlegen nie bestätigt, weil die Bestätigung
  // erst über den Link in der Mail kommt (ENABLE_EMAIL_AUTOCONFIRM=false).
  if (isSet(user.email_confirmed_at) || isSet(user.phone_confirmed_at) || isSet(user.confirmed_at)) return "allow";
  // Kein Sonderfall für Einladungen: GoTrue ruft den Hook bei /invite auf, BEVOR invited_at gesetzt
  // ist. Eine Einladung sieht hier aus wie eine Selbst-Registrierung ohne Token und wird abgelehnt,
  // solange der Hook an ist. „Create new user“ im Studio (Admin-API) ruft den Hook gar nicht auf
  // und geht deshalb immer.
  return "check";
}

/**
 * @param {any} payload  Hook-Payload von GoTrue ({ metadata, user })
 * @param {{ TURNSTILE_SECRET_KEY?: string, TURNSTILE_HOSTNAMES?: string }} env
 * @param {typeof fetch} fetchFn
 * @returns {Promise<{ allow: boolean, reason: string }>}  reason ist nur fürs Log (ohne Token, ohne Secret)
 */
export async function decide(payload, env, fetchFn) {
  const secret = String(env?.TURNSTILE_SECRET_KEY ?? "").trim();
  // Ohne Schlüssel ist der Schutz aus: alles läuft wie ohne Hook.
  if (!secret) return allow("not_configured");

  const user = payload?.user;
  if (!user || typeof user !== "object") return reject("invalid_payload");
  const kind = signupKind(user);
  if (kind === "reject") return reject("unknown_provider");
  if (kind === "allow") return allow("not_self_signup");

  const token = user.user_metadata?.turnstile_token;
  if (typeof token !== "string" || !token) return reject("missing_token");
  if (token.length > MAX_TOKEN_LENGTH) return reject("token_too_long");

  const form = new URLSearchParams();
  form.set("secret", secret);
  form.set("response", token);
  const ip = payload?.metadata?.ip_address;
  if (typeof ip === "string" && ip) form.set("remoteip", ip);
  // Bewusst kein idempotency_key: Ein Token gilt genau einmal. Mit einem Schlüssel ließe sich
  // dasselbe Token für mehrere Konten bestätigen.

  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), VERIFY_TIMEOUT_MS);
  let result;
  try {
    const response = await fetchFn(SITEVERIFY_URL, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: form.toString(),
      signal: abort.signal,
    });
    if (!response.ok) return reject(`siteverify_http_${response.status}`);
    result = await response.json();
  } catch {
    // Cloudflare nicht erreichbar oder zu langsam: lieber ablehnen als ungeprüft anlegen.
    return reject("siteverify_unreachable");
  } finally {
    clearTimeout(timer);
  }

  if (!result || result.success !== true) {
    const codes = Array.isArray(result?.["error-codes"]) ? result["error-codes"].map(String).join(",").slice(0, 200) : "";
    return reject(codes ? `siteverify_failed:${codes}` : "siteverify_failed");
  }
  if (result.action !== EXPECTED_ACTION) return reject("wrong_action");

  const hostnames = String(env?.TURNSTILE_HOSTNAMES ?? "").split(",").map((h) => h.trim().toLowerCase()).filter(Boolean);
  if (hostnames.length && !hostnames.includes(String(result.hostname ?? "").toLowerCase())) return reject("wrong_hostname");

  return allow("verified");
}
