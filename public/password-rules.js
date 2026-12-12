// Passwort-Regeln und Stärke-Anzeige für neue Passwörter (Registrierung,
// Passwort vergessen, Passwort ändern).
//
// DIESELBEN REGELN stehen in:
//   - App-Server:   xyntal-app-windows/server/src/auth/passwordPolicy.ts (verbindlich, plus Datenleck-Prüfung)
//   - Desktop-App:  xyntal-app-windows/qml/components/PasswordRules.js
//   - iPhone-App:   ios/Xyntal/Support/PasswordRules.swift
// Für Website-Konten setzt Supabase dieselben Mindestregeln durch
// (Auth > Passwort-Einstellungen, siehe ANMELDUNG-EINRICHTEN.md). Tests: tests/password-rules.cjs.
(function (root) {
  "use strict";
  const MIN_LENGTH = 10;
  const MAX_LENGTH = 512;
  const COMMON = new Set(["password", "passwort", "qwertz", "qwerty", "asdf", "asdfgh", "yxcvbn", "zxcvbn", "abc", "abcdef",
    "letmein", "welcome", "willkommen", "admin", "administrator", "login", "iloveyou", "ichliebedich",
    "hallo", "hello", "master", "monkey", "dragon", "football", "fussball", "baseball", "sunshine",
    "princess", "shadow", "superman", "batman", "starwars", "pokemon", "schatz", "sommer", "winter",
    "frühling", "fruehling", "herbst", "geheim", "secret", "test", "testtest", "xyntal", "changeme",
    "trustno", "whatever", "freedom", "deutschland", "berlin", "hamburg", "muenchen", "münchen"]);

  // Wie Supabase (lower_upper_letters_digits_symbols): nur a–z, A–Z, 0–9 und diese Sonderzeichen zählen.
  const SYMBOLS = "!@#$%^&*()_+-=[]{};'\\:\"|<>?,./`~";
  const isLetter = (c) => c.toLowerCase() !== c.toUpperCase();
  const isLower = (c) => c >= "a" && c <= "z";
  const isUpper = (c) => c >= "A" && c <= "Z";
  const isDigit = (c) => c >= "0" && c <= "9";
  const isSymbol = (c) => SYMBOLS.includes(c);

  function hints(email, name) {
    const local = String(email || "").split("@")[0];
    return [local, ...String(name || "").split(/\s+/)].filter((h) => h.trim().length >= 3);
  }

  function guessable(v, hintList) {
    const lower = v.toLowerCase();
    const cs = Array.from(lower);
    if (!cs.length) return false;
    if (COMMON.has(cs.filter(isLetter).join(""))) return true;
    const counts = {};
    let max = 0;
    for (const c of cs) { counts[c] = (counts[c] || 0) + 1; max = Math.max(max, counts[c]); }
    if (max / cs.length > 0.6) return true;
    return hintList.some((h) => { const x = h.trim().toLowerCase(); return x.length >= 3 && lower.includes(x); });
  }

  const RULES = [
    { id: "length", text: "Mindestens 10 Zeichen" },
    { id: "case", text: "Groß- und Kleinbuchstaben" },
    { id: "digit", text: "Mindestens eine Zahl" },
    { id: "symbol", text: "Mindestens ein Sonderzeichen (z. B. ! ? # -)" },
    { id: "guess", text: "Nicht leicht zu erraten (kein häufiges Passwort, nicht dein Name oder deine E-Mail)" },
  ];

  /** { length, case, digit, symbol, guess } → true/false */
  function check(value, email, name) {
    const v = String(value || "");
    const cs = Array.from(v);
    return {
      length: v.length >= MIN_LENGTH && v.length <= MAX_LENGTH,
      case: cs.some(isLower) && cs.some(isUpper),
      digit: cs.some(isDigit),
      symbol: cs.some(isSymbol),
      guess: v.length > 0 && !guessable(v, hints(email, name)),
    };
  }

  function allMet(value, email, name) {
    const r = check(value, email, name);
    return RULES.every((x) => r[x.id]);
  }

  /** 0 leer, 1 schwach, 2 mittel, 3 gut (alle Regeln), 4 stark (alle Regeln und 14+ Zeichen) */
  function level(value, email, name) {
    const v = String(value || "");
    if (!v) return 0;
    const r = check(v, email, name);
    const met = RULES.filter((x) => r[x.id]).length;
    if (!r.guess) return 1;
    if (met === RULES.length) return v.length >= 14 ? 4 : 3;
    return met >= 4 ? 2 : 1;
  }

  /** Erste offene Regel als Satz für die Fehlermeldung, sonst "". */
  function problem(value, email, name) {
    if (!String(value || "")) return "Bitte gib ein Passwort ein.";
    if (allMet(value, email, name)) return "";
    return "Dein Passwort erfüllt noch nicht alle Anforderungen.";
  }

  const LABELS = ["Passwort-Stärke", "Schwach", "Mittel", "Gut", "Stark"];
  const tr = (s) => (root.XyntalI18n ? root.XyntalI18n.t(s) : s);

  /**
   * Baut Stärke-Balken und Regel-Liste in `box` und hält sie aktuell.
   * opts.email / opts.name: Eingabefelder (oder Funktionen), deren Inhalt nicht im Passwort stehen darf.
   * Rückgabe: { shout() } markiert offene Regeln rot (nach einem Absenden).
   */
  function attach(input, box, opts = {}) {
    if (!input || !box) return { shout() {}, update() {} };
    const read = (src) => (typeof src === "function" ? src() : src && "value" in src ? src.value : "");
    box.classList.add("pw-rules");
    box.dataset.level = "0";
    box.innerHTML = "";
    const head = document.createElement("div");
    head.className = "pw-rules-head";
    const bars = document.createElement("span");
    bars.className = "pw-rules-bars";
    bars.setAttribute("aria-hidden", "true");
    for (let i = 0; i < 4; i++) bars.appendChild(document.createElement("i"));
    const label = document.createElement("span");
    label.className = "pw-rules-label";
    label.setAttribute("aria-live", "polite");
    head.append(bars, label);
    const list = document.createElement("ul");
    list.className = "pw-rules-list";
    list.setAttribute("aria-label", "Passwort-Anforderungen");
    const items = {};
    for (const rule of RULES) {
      const li = document.createElement("li");
      li.dataset.rule = rule.id;
      const dot = document.createElement("span");
      dot.className = "pw-rules-dot";
      dot.setAttribute("aria-hidden", "true");
      dot.innerHTML = '<svg viewBox="0 0 16 16"><path d="M4 8.4 6.8 11 12 5.4"/></svg>';
      const text = document.createElement("span");
      text.textContent = rule.text;
      const sr = document.createElement("span");
      sr.className = "sr-only pw-rules-sr";
      li.append(dot, text, sr);
      list.appendChild(li);
      items[rule.id] = { li, sr };
    }
    box.append(head, list);

    let shouting = false;
    function update() {
      const v = input.value;
      const email = read(opts.email), name = read(opts.name);
      const r = check(v, email, name);
      const lvl = level(v, email, name);
      box.dataset.level = String(lvl);
      label.textContent = tr(LABELS[lvl]);
      let all = true;
      for (const rule of RULES) {
        const ok = r[rule.id];
        all = all && ok;
        items[rule.id].li.classList.toggle("is-met", ok);
        items[rule.id].li.classList.toggle("is-missing", !ok && shouting);
        items[rule.id].sr.textContent = " – " + tr(ok ? "erfüllt" : "fehlt noch");
      }
      if (all) shouting = false;
    }
    input.addEventListener("input", update);
    for (const src of [opts.email, opts.name]) if (src && src.addEventListener) src.addEventListener("input", update);
    update();
    return {
      update,
      shout() { shouting = true; update(); },
    };
  }

  const api = { MIN_LENGTH, MAX_LENGTH, RULES, check, allMet, level, problem, attach };
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.XyntalPassword = api;
})(typeof window !== "undefined" ? window : globalThis);
