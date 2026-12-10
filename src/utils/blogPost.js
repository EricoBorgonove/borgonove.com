// Helpers shared by the public blog pages and the admin.

export function pickLocalized(post, field, isEn) {
  const ptValue = post?.[`${field}_pt`] || "";
  const enValue = post?.[`${field}_en`] || "";
  return isEn ? enValue || ptValue : ptValue || enValue;
}

/** "YYYY-MM-DD HH:MM:SS" -> "7 de dezembro de 2026" / "December 7, 2026". */
export function formatPostDate(value, isEn, options = { day: "2-digit", month: "long", year: "numeric" }) {
  if (!value) return "";
  const date = new Date(String(value).replace(" ", "T"));
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat(isEn ? "en-US" : "pt-BR", options).format(date);
}
