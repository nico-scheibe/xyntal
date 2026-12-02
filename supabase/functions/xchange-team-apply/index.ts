import { handle } from "./handler.mjs";

// Bewerbung fürs Xchange-Team (/xchange#bewerbung): Anmeldung (Access-Token) und Cloudflare Turnstile prüfen, dann
// public.apply_for_xchange_team mit dem Dienstschlüssel aufrufen. Ablauf und Antworten stehen in handler.mjs.
// Fehlt TURNSTILE_SECRET_KEY, lehnt die Funktion alles ab (503 captcha_not_configured).

Deno.serve((request) =>
  handle(request, {
    TURNSTILE_SECRET_KEY: Deno.env.get("TURNSTILE_SECRET_KEY") ?? "",
    TURNSTILE_HOSTNAMES: Deno.env.get("TURNSTILE_HOSTNAMES") ?? "",
    SUPABASE_URL: Deno.env.get("SUPABASE_URL") ?? "",
    SUPABASE_SERVICE_ROLE_KEY: Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
  }, fetch, (reason) => {
    // Do not log the token, the secrets, or anything from the application itself.
    console.warn("Xchange team application not stored:", reason);
  })
);
