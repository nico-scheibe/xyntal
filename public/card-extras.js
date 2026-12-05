// Eigene Angaben der Xyntal-Karte (waitlist_cards.extras, Migration 20261214120000_karten_eigene_angaben.sql):
// freie Text-Felder, Socials, eigene Bezeichnung und eigener „Ich suche“-Text.
// Gemeinsam für xcard.js (Karte als HTML), card-builder.js (Editor, Feed-Bild) und card-story.js (Story-Bild).
// Grenzen wie in der Datenbank; ohne diese Datei zeigen die Karten einfach keine eigenen Angaben.
(() => {
  const MAX = { fields: 6, socials: 8, label: 30, text: 160, role: 40, looking: 60, url: 200 };
  const BLOCKS = ["place", "pitch", "skills", "stats", "looking"];
  const FIELD_ID = /^f_[0-9a-z]{4,8}$/;
  // Wie die Prüfung in der Datenbank: Domain mit Punkt, optional Port, dann Pfad/Query ohne Leerraum
  const URL_RE = /^https?:\/\/[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+(:\d{1,5})?([/?#][^\s<>"]*)?$/i;
  const line = (s, max) => String(s ?? "").replace(/\s+/g, " ").trim().slice(0, max);

  // Eingabe („instagram.com/name“ oder volle Adresse) → Adresse mit https:// oder "" (ungültig)
  function url(raw) {
    let s = String(raw ?? "").trim();
    if (!s) return "";
    if (!/^https?:\/\//i.test(s)) s = `https://${s.replace(/^\/+/, "")}`;
    return s.length <= MAX.url && URL_RE.test(s) ? s : "";
  }
  const newId = () => `f_${Array.from({ length: 6 }, () => "0123456789abcdefghijklmnopqrstuvwxyz"[Math.floor(Math.random() * 36)]).join("")}`;

  // Gespeicherte/empfangene Angaben absichern: nur bekannte Schlüssel, leere Felder fallen weg
  function clean(raw) {
    const e = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
    const ids = new Set(), urls = new Set();
    const fields = (Array.isArray(e.fields) ? e.fields : [])
      .filter((f) => f && typeof f === "object" && FIELD_ID.test(f.id) && !ids.has(f.id) && ids.add(f.id))
      .map((f) => ({ id: f.id, label: line(f.label, MAX.label), text: line(f.text, MAX.text) }))
      .filter((f) => f.text).slice(0, MAX.fields);
    const socials = (Array.isArray(e.socials) ? e.socials : [])
      .map((s) => (typeof s === "string" ? url(s) : ""))
      .filter((s) => s && !urls.has(s) && urls.add(s)).slice(0, MAX.socials);
    return { fields, socials, role_text: line(e.role_text, MAX.role), looking_text: line(e.looking_text, MAX.looking) };
  }
  // Für das Speichern: nur, was etwas enthält
  function compact(raw) {
    const x = clean(raw), out = {};
    if (x.fields.length) out.fields = x.fields;
    if (x.socials.length) out.socials = x.socials;
    if (x.role_text) out.role_text = x.role_text;
    if (x.looking_text) out.looking_text = x.looking_text;
    return out;
  }

  // Bausteine der Karte in Reihenfolge (design.order/design.off): feste Blöcke, „socials“ und die Feld-IDs.
  // Was in order fehlt (neue Felder, alte Karten), kommt hinten dazu.
  function layout(design, extras) {
    const d = design && typeof design === "object" ? design : {}, x = extras || clean(null);
    const extra = ["socials", ...x.fields.map((f) => f.id)];
    const valid = new Set([...BLOCKS, ...extra]);
    const order = (Array.isArray(d.order) ? d.order.filter((b) => valid.has(b)) : []).concat(BLOCKS, extra).filter((b, i, a) => a.indexOf(b) === i);
    const off = Array.isArray(d.off) ? d.off.filter((b) => valid.has(b)) : [];
    return { order, off, shown: order.filter((b) => !off.includes(b)) };
  }

  // Socials: Plattform aus der Adresse (link-icons.js), sonst Weltkugel und Domain als Name
  const GLOBE = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.6 2.6 3.9 5.6 3.9 9s-1.3 6.4-3.9 9c-2.6-2.6-3.9-5.6-3.9-9S9.4 5.6 12 3z"/></svg>';
  const host = (u) => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return ""; } };
  const kind = (u) => (window.XyntalLinkIcons ? window.XyntalLinkIcons.guess(u) : "globe");
  const label = (u) => { const k = kind(u); return k === "globe" || !window.XyntalLinkIcons ? host(u) || "Website" : window.XyntalLinkIcons.labels[k] || host(u); };
  const icon = (u) => (window.XyntalLinkIcons ? window.XyntalLinkIcons.svg(kind(u)) : GLOBE);

  window.XyntalCardExtras = { MAX, BLOCKS, FIELD_ID, clean, compact, layout, url, newId, label, icon, kind };
})();
