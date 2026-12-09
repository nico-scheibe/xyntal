// Admin → Karten: Steht eine Karte in der Mitgliederliste (/mitglieder), und wenn nicht, warum?
// Wahrheitsquelle ist die Antwort von get_member_cards() (listedIds = user_ids daraus), nicht is_public.
// Der Grund ist eine Herleitung aus dem, was ein Admin lesen darf: Geburtsdaten und age_ok() gehören
// bewusst nicht dazu, deshalb bleibt am Ende nur „Altersnachweis fehlt“ oder „nicht eindeutig“.
// Reine Logik ohne DOM, vor admin.js eingebunden. Test: node tests/admin-card-reason.cjs
(() => {
  const REASON_LABELS = {
    no_account: "Kein Konto verknüpft",
    rejected: "Profil abgelehnt",
    banned: "Konto gesperrt",
    hidden: "Von einem Admin ausgeblendet",
    age: "Altersnachweis fehlt (kein Geburtsdatum oder unter 16)",
    unknown: "Grund nicht eindeutig (kein Wunsch-Link oder Altersnachweis fehlt)",
  };
  const has = (ids, id) => !!ids && typeof ids.has === "function" && ids.has(id);
  const lookup = (byId, id) => (byId && typeof byId.get === "function" ? byId.get(id) : null) || null;

  // null = Karte steht in der Mitgliederliste; sonst der Code der ersten zutreffenden Regel.
  // Fehlt zu einer user_id der Eintrag aus admin_members(), entfallen „abgelehnt“ und „gesperrt“.
  function cardListReason(card, listedIds, memberById) {
    const userId = card && card.user_id;
    if (!userId) return "no_account";
    if (has(listedIds, userId)) return null;
    const member = lookup(memberById, userId);
    if (member && member.status === "rejected") return "rejected";
    if (member && member.banned === true) return "banned";
    if (card.admin_hidden === true) return "hidden";
    return card.handle ? "age" : "unknown";
  }
  const reasonLabel = (code) => (code && REASON_LABELS[code]) || "";
  // Aus der Antwort von get_member_cards() die Menge der gelisteten Konten; null, wenn die Antwort keine Liste ist
  const listedIdsFrom = (rows) => (Array.isArray(rows) ? new Set(rows.map((row) => row && row.user_id).filter(Boolean)) : null);

  window.XyntalAdminCardList = { cardListReason, reasonLabel, listedIdsFrom, REASON_LABELS };
})();
