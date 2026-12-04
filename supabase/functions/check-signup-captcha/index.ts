import { Webhook } from "https://esm.sh/standardwebhooks@1.0.0";
import { decide, REJECT_MESSAGE } from "./decide.mjs";

// Auth-Hook „before user created“: Bot-Schutz (Cloudflare Turnstile) nur für die Konto-Anlage.
// Das eingebaute GoTrue-Captcha bleibt aus, weil es auch Passwort-Login und E-Mail-Link prüft
// und die Desktop-App diese ohne Token aufruft. Wann geprüft wird, steht in decide.mjs.

const JSON_HEADERS = { "content-type": "application/json" };

Deno.serve(async (request) => {
  if (request.method !== "POST") return new Response("Method not allowed", { status: 405 });

  const hookSecret = Deno.env.get("BEFORE_USER_CREATED_HOOK_SECRET");
  if (!hookSecret) {
    console.error("Signup captcha hook is missing required configuration");
    return new Response("Signup captcha hook is not configured", { status: 500 });
  }

  const rawBody = await request.text();
  let payload: unknown;
  try {
    const verifier = new Webhook(hookSecret.replace(/^v1,whsec_/, ""));
    payload = verifier.verify(rawBody, Object.fromEntries(request.headers));
  } catch {
    return new Response("Invalid webhook signature", { status: 401 });
  }

  const verdict = await decide(payload, {
    TURNSTILE_SECRET_KEY: Deno.env.get("TURNSTILE_SECRET_KEY") ?? "",
    TURNSTILE_HOSTNAMES: Deno.env.get("TURNSTILE_HOSTNAMES") ?? "",
  }, fetch);

  if (verdict.allow) return new Response("{}", { status: 200, headers: JSON_HEADERS });

  // Do not log the token, the secret, the email address, or the request body.
  console.warn("Signup rejected by captcha check", verdict.reason);
  // HTTP 200 mit error-Objekt: So reicht GoTrue http_code und message an den Aufrufer weiter.
  return new Response(JSON.stringify({ error: { http_code: 400, message: REJECT_MESSAGE } }), {
    status: 200,
    headers: JSON_HEADERS,
  });
});
