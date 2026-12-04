// Supabase-Verbindung. Beide Werte sind öffentlich und dürfen im Browser stehen –
// geschützt werden die Daten durch die Row-Level-Security-Regeln in supabase/schema.sql.
// Niemals den "secret" / "service_role" Key hier eintragen!
window.XYNTAL_CONFIG = {
  supabaseUrl: "https://db.xyntal.de",
  supabaseKey: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJyb2xlIjoiYW5vbiIsImlzcyI6InN1cGFiYXNlIiwiaWF0IjoxNzk0MTc3MzEwLCJleHAiOjE5NTE4NTczMTB9.1H1nAG_eqZLMIsCvkNDqdCGDluTM0p3zhdx5aWLvToQ",
  // Einladungslink zum Xchange-Discord, z. B. "https://discord.gg/abc123". Leer = Hinweis auf /xchange.
  xchangeInvite: "https://discord.gg/ehTYCDjJyk",
  // Cloudflare Turnstile (Bot-Schutz bei „Konto anlegen“ und im Bewerbungsformular auf /xchange): der Site Key des Widgets „Xyntal Registrierung“
  // (Hostnamen xyntal.com und xyntal.de). Er ist öffentlich und darf im Browser stehen; der Secret Key
  // gehört NICHT hierher, sondern in die .env von Supabase. Solange der Hook auf dem Server aus ist
  // (BEFORE_USER_CREATED_HOOK_ENABLED), wird das mitgeschickte Token ignoriert.
  // Leer = kein Widget, es wird nichts von Cloudflare geladen; das Bewerbungsformular auf /xchange nimmt dann nichts an.
  turnstileSiteKey: "0x4AAAAAAF6G2u9cPt2r7APO",
};
