// Bewerbung fürs Xchange-Team annehmen (/xchange#bewerbung): erst Cloudflare Turnstile prüfen, dann die
// Datenbankfunktion public.apply_for_xchange_team mit dem Dienstschlüssel aufrufen. Seit der Migration
// 20261202150000 darf nur noch service_role diese Funktion ausführen – ein Skript kommt an Turnstile nicht vorbei.
// Reine Logik ohne Deno-Abhängigkeit (Request/Response sind Web-Standard), damit sie sich aus Node testen lässt
// (tests/xchange-team-function.cjs). index.ts reicht nur Anfrage und Umgebung durch.

export const SITEVERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";
export const EXPECTED_ACTION = "xchange_team";
// Von diesen Adressen darf ein Browser die Funktion aufrufen (localhost: python3 server.py).
export const ALLOWED_ORIGINS = ["https://xyntal.com", "https://www.xyntal.com", "https://xyntal.de", "https://www.xyntal.de", "http://localhost:4173"];
export const MAX_BODY_BYTES = 16 * 1024;
export const CAPTCHA_MESSAGE = "XCHANGE_TEAM_CAPTCHA";
const MAX_TOKEN_LENGTH = 2048;
const VERIFY_TIMEOUT_MS = 5000;
const RPC_TIMEOUT_MS = 10000;
// Genau die Parameter von apply_for_xchange_team (Migration 20261202130000). Alles andere im Body wird verworfen.
const TEXT_FIELDS = ["p_role", "p_name", "p_email", "p_discord", "p_age_group", "p_hours", "p_motivation", "p_role_answer", "p_experience", "p_link", "p_lang", "p_website"];

function corsHeaders(origin) {
  const headers = { vary: "Origin" };
  if (origin && ALLOWED_ORIGINS.includes(origin)) {
    headers["access-control-allow-origin"] = origin;
    headers["access-control-allow-methods"] = "POST, OPTIONS";
    headers["access-control-allow-headers"] = "authorization, apikey, content-type, x-client-info";
    headers["access-control-max-age"] = "600";
  }
  return headers;
}
function json(status, body, origin) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders(origin), "content-type": "application/json", "cache-control": "no-store" },
  });
}

// Body lesen, aber nie mehr als MAX_BODY_BYTES annehmen. null = zu groß.
async function readBody(request) {
  const declared = Number(request.headers.get("content-length") || 0);
  if (declared > MAX_BODY_BYTES) return null;
  if (!request.body) return "";
  const reader = request.body.getReader();
  const chunks = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_BODY_BYTES) {
      try { await reader.cancel(); } catch { /* egal */ }
      return null;
    }
    chunks.push(value);
  }
  const all = new Uint8Array(size);
  let at = 0;
  for (const chunk of chunks) { all.set(chunk, at); at += chunk.byteLength; }
  return new TextDecoder().decode(all);
}

// Nur die bekannten Felder, mit geprüften Typen. Rückgabe: { args } oder { field } (erstes Feld mit falschem Typ).
export function pickArgs(body) {
  const args = {};
  for (const name of TEXT_FIELDS) {
    const value = body[name] ?? "";
    if (typeof value !== "string") return { field: name.slice(2) };
    args[name] = value;
  }
  const consent = body.p_consent ?? false;
  if (typeof consent !== "boolean") return { field: "consent" };
  args.p_consent = consent;
  return { args };
}

/**
 * Token bei Cloudflare bestätigen lassen.
 * @returns {Promise<{ ok: boolean, reason: string, unavailable?: boolean }>}  reason ist nur fürs Log (ohne Token, ohne Secret)
 */
export async function verifyToken(token, env, fetchFn) {
  const form = new URLSearchParams();
  form.set("secret", String(env.TURNSTILE_SECRET_KEY).trim());
  form.set("response", token);
  // Bewusst kein remoteip: X-Forwarded-For und X-Real-IP kann der Aufrufer selbst setzen, die Adresse wäre nicht verlässlich.
  // Bewusst kein idempotency_key: Ein Token gilt genau einmal.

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
    if (!response.ok) return { ok: false, unavailable: true, reason: `siteverify_http_${response.status}` };
    result = await response.json();
  } catch {
    // Cloudflare nicht erreichbar oder zu langsam: lieber ablehnen als ungeprüft speichern.
    return { ok: false, unavailable: true, reason: "siteverify_unreachable" };
  } finally {
    clearTimeout(timer);
  }

  if (!result || result.success !== true) {
    const codes = Array.isArray(result?.["error-codes"]) ? result["error-codes"].map(String).join(",").slice(0, 200) : "";
    return { ok: false, reason: codes ? `siteverify_failed:${codes}` : "siteverify_failed" };
  }
  if (result.action !== EXPECTED_ACTION) return { ok: false, reason: "wrong_action" };
  const hostnames = String(env.TURNSTILE_HOSTNAMES ?? "").split(",").map((h) => h.trim().toLowerCase()).filter(Boolean);
  if (hostnames.length && !hostnames.includes(String(result.hostname ?? "").toLowerCase())) return { ok: false, reason: "wrong_hostname" };
  return { ok: true, reason: "verified" };
}

/**
 * @param {Request} request
 * @param {{ TURNSTILE_SECRET_KEY?: string, TURNSTILE_HOSTNAMES?: string, SUPABASE_URL?: string, SUPABASE_SERVICE_ROLE_KEY?: string }} env
 * @param {typeof fetch} fetchFn
 * @param {(reason: string) => void} [log]  bekommt nur Gründe, nie Token, Schlüssel oder Angaben aus der Bewerbung
 * @returns {Promise<Response>}
 */
export async function handle(request, env, fetchFn, log = () => {}) {
  const origin = request.headers.get("origin") || "";
  // Browser von fremden Seiten: abweisen. Ohne Origin (kein Browser) entscheidet allein das Token.
  if (origin && !ALLOWED_ORIGINS.includes(origin)) return json(403, { message: "origin_not_allowed" }, "");
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: corsHeaders(origin) });
  if (request.method !== "POST") {
    return new Response(JSON.stringify({ message: "method_not_allowed" }), {
      status: 405,
      headers: { ...corsHeaders(origin), "content-type": "application/json", allow: "POST, OPTIONS" },
    });
  }

  // Ohne Schlüssel wird NICHT durchgelassen: Diese Funktion ist der einzige Weg zur Bewerbung.
  const secret = String(env?.TURNSTILE_SECRET_KEY ?? "").trim();
  if (!secret) { log("captcha_not_configured"); return json(503, { message: "captcha_not_configured" }, origin); }
  const supabaseUrl = String(env?.SUPABASE_URL ?? "").trim().replace(/\/+$/, "");
  const serviceKey = String(env?.SUPABASE_SERVICE_ROLE_KEY ?? "").trim();
  if (!supabaseUrl || !serviceKey) { log("database_not_configured"); return json(503, { message: "not_configured" }, origin); }

  let text;
  try { text = await readBody(request); } catch { text = ""; }
  if (text === null) return json(413, { message: "XCHANGE_TEAM_TOO_LARGE" }, origin);
  let body;
  try { body = JSON.parse(text); } catch { body = null; }
  if (!body || typeof body !== "object" || Array.isArray(body)) return json(400, { message: "XCHANGE_TEAM_BAD_REQUEST" }, origin);

  const picked = pickArgs(body);
  if (!picked.args) return json(400, { code: "22023", message: `XCHANGE_TEAM_INVALID:${picked.field}` }, origin);

  const token = body.turnstile_token;
  if (typeof token !== "string" || !token || token.length > MAX_TOKEN_LENGTH) {
    log("missing_token");
    return json(403, { message: CAPTCHA_MESSAGE }, origin);
  }
  const verdict = await verifyToken(token, { ...env, TURNSTILE_SECRET_KEY: secret }, fetchFn);
  if (!verdict.ok) {
    log(verdict.reason);
    return verdict.unavailable
      ? json(503, { message: "captcha_unavailable" }, origin)
      : json(403, { message: CAPTCHA_MESSAGE }, origin);
  }

  // Datenbankfunktion mit dem Dienstschlüssel aufrufen. Ihre Prüfungen (Felder, Mengenbremse, Honeypot) gelten weiter.
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), RPC_TIMEOUT_MS);
  let status, answer;
  try {
    const response = await fetchFn(`${supabaseUrl}/rest/v1/rpc/apply_for_xchange_team`, {
      method: "POST",
      headers: { apikey: serviceKey, authorization: `Bearer ${serviceKey}`, "content-type": "application/json" },
      body: JSON.stringify(picked.args),
      signal: abort.signal,
    });
    status = response.status;
    if (response.ok) return json(200, { ok: true }, origin);
    answer = await response.json().catch(() => null);
  } catch {
    log("database_unreachable");
    return json(502, { message: "XCHANGE_TEAM_SERVER" }, origin);
  } finally {
    clearTimeout(timer);
  }

  // Nur die beiden bekannten Meldungen der Funktion gehen unverändert an den Aufrufer, alles andere bleibt intern.
  const code = typeof answer?.code === "string" ? answer.code.slice(0, 20) : "";
  const message = typeof answer?.message === "string" ? answer.message : "";
  if (/^XCHANGE_TEAM_INVALID:[a-z_]{1,40}$/.test(message)) return json(400, { code, message }, origin);
  if (message === "XCHANGE_TEAM_RATE") return json(429, { code, message }, origin);
  log(`database_error_${status}${code ? "_" + code : ""}`);
  // PGRST202: Die Datenbankfunktion fehlt (Migration 20261202130000 noch nicht ausgeführt).
  if (code === "PGRST202") return json(503, { message: "not_configured" }, origin);
  return json(502, { message: "XCHANGE_TEAM_SERVER" }, origin);
}
