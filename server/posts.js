// Validation of blog posts written in the admin. Content is plain text: the
// pages render it as paragraphs through React, which escapes it, so there is
// no HTML to sanitize. Tags typed in a post show up as text.

export const POST_LIMITS = {
  slug: 170,
  title: 255,
  excerpt: 2000,
  content: 200_000,
  cover: 600,
};

const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export class PostError extends Error {
  constructor(code, status = 400) {
    super(code);
    this.code = code;
    this.status = status;
  }
}

/** Same result as the PHP api_slugify: ASCII, lowercase, words joined by "-". */
export function slugify(value) {
  const slug = String(value ?? "")
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, POST_LIMITS.slug)
    .replace(/-+$/, "");
  return slug || "post";
}

export function isValidSlug(value) {
  return typeof value === "string" && value.length <= 180 && SLUG_PATTERN.test(value);
}

function pad(value) {
  return String(value).padStart(2, "0");
}

/** Current time as "YYYY-MM-DD HH:MM:SS" at a fixed offset such as "-03:00". */
export function nowAt(offset, date = new Date()) {
  const sign = offset.startsWith("-") ? -1 : 1;
  const [hours, minutes] = offset.slice(1).split(":").map(Number);
  const shifted = new Date(date.getTime() + sign * (hours * 60 + minutes) * 60_000);
  return (
    `${shifted.getUTCFullYear()}-${pad(shifted.getUTCMonth() + 1)}-${pad(shifted.getUTCDate())} ` +
    `${pad(shifted.getUTCHours())}:${pad(shifted.getUTCMinutes())}:${pad(shifted.getUTCSeconds())}`
  );
}

const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?)?$/;

/** Accepts "YYYY-MM-DD[ HH:MM[:SS]]" (or with "T"); returns the DATETIME text or null. */
export function parseDateTime(value) {
  const match = DATE_PATTERN.exec(value);
  if (!match) return null;
  const [, year, month, day, hour = "00", minute = "00", second = "00"] = match;
  const numbers = [year, month, day, hour, minute, second].map(Number);
  const check = new Date(Date.UTC(numbers[0], numbers[1] - 1, numbers[2], numbers[3], numbers[4], numbers[5]));
  const valid =
    numbers[0] >= 2000 &&
    numbers[0] <= 2100 &&
    check.getUTCMonth() === numbers[1] - 1 &&
    check.getUTCDate() === numbers[2] &&
    numbers[3] < 24 &&
    numbers[4] < 60 &&
    numbers[5] < 60;
  return valid ? `${year}-${month}-${day} ${hour}:${minute}:${second}` : null;
}

function text(body, field) {
  const value = body[field];
  if (value === undefined || value === null) return "";
  if (typeof value === "number") return String(value);
  if (typeof value !== "string") throw new PostError("CAMPOS_INVALIDOS");
  return value.trim();
}

function checkLength(value, limit, code) {
  if (value.length > limit) throw new PostError(code);
}

function normalizeCover(value) {
  if (!value) return null;
  checkLength(value, POST_LIMITS.cover, "CAPA_INVALIDA");
  if (value.startsWith("/") && !value.startsWith("//") && !/[\s"'<>\\]/.test(value)) return value;
  try {
    const url = new URL(value);
    if (url.protocol === "https:" || url.protocol === "http:") return value;
  } catch {
    // Falls through to the error below.
  }
  throw new PostError("CAPA_INVALIDA");
}

/**
 * Validates the admin form. Returns the columns to save, with `slugBase`
 * still to be made unique. `now` is "YYYY-MM-DD HH:MM:SS" in DB_TIMEZONE.
 */
export function normalizePostInput(body, { now }) {
  if (!body || typeof body !== "object" || Array.isArray(body)) throw new PostError("CAMPOS_INVALIDOS");

  const post = {
    title_pt: text(body, "title_pt"),
    title_en: text(body, "title_en"),
    excerpt_pt: text(body, "excerpt_pt"),
    excerpt_en: text(body, "excerpt_en"),
    content_pt: text(body, "content_pt"),
    content_en: text(body, "content_en"),
  };

  if (!post.title_pt && !post.title_en) throw new PostError("TITULO_OBRIGATORIO");
  if (!post.content_pt && !post.content_en) throw new PostError("CONTEUDO_OBRIGATORIO");
  checkLength(post.title_pt, POST_LIMITS.title, "TITULO_LONGO");
  checkLength(post.title_en, POST_LIMITS.title, "TITULO_LONGO");
  checkLength(post.excerpt_pt, POST_LIMITS.excerpt, "RESUMO_LONGO");
  checkLength(post.excerpt_en, POST_LIMITS.excerpt, "RESUMO_LONGO");
  checkLength(post.content_pt, POST_LIMITS.content, "CONTEUDO_LONGO");
  checkLength(post.content_en, POST_LIMITS.content, "CONTEUDO_LONGO");

  const status = text(body, "status").toLowerCase() || "draft";
  if (status !== "draft" && status !== "published") throw new PostError("STATUS_INVALIDO");
  post.status = status;

  const rawDate = text(body, "published_at");
  let publishedAt = null;
  if (rawDate) {
    publishedAt = parseDateTime(rawDate);
    if (!publishedAt) throw new PostError("DATA_INVALIDA");
  }
  post.published_at = status === "published" ? publishedAt || now : null;

  post.cover_image_url = normalizeCover(text(body, "cover_image_url"));
  post.slugBase = slugify(text(body, "slug") || post.title_pt || post.title_en);
  return post;
}

/** "-2", "-3"… until the slug is free (the post's own id excluded). */
export async function uniqueSlug(base, isTaken, exceptId = 0) {
  let candidate = base;
  for (let suffix = 2; await isTaken(candidate, exceptId); suffix += 1) {
    if (suffix > 1000) throw new PostError("SLUG_EM_USO", 409);
    candidate = `${base}-${suffix}`;
  }
  return candidate;
}

/** Positive integer id from the body or query string, or null. */
export function parseId(value) {
  const id = typeof value === "number" ? value : /^\d{1,10}$/.test(String(value ?? "")) ? Number(value) : NaN;
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}
