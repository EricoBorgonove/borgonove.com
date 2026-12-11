// Validation of blog posts written in the admin. Content is plain text: the
// pages render it as paragraphs through React, which escapes it, so there is
// no HTML to sanitize. Tags typed in a post show up as text.
import { isValidSlug, POST_LIMITS, POST_STATUSES, postProblem, slugify, STATUS_ACTIONS } from "../shared/blog.js";

export { isValidSlug, POST_LIMITS, slugify };

/** Error answered as { ok: false, error: code, field? }. */
export class PostError extends Error {
  constructor(code, status = 400, field = undefined) {
    super(code);
    this.code = code;
    this.status = status;
    this.field = field;
  }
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
  if (typeof value !== "string") throw new PostError("CAMPOS_INVALIDOS", 400, field);
  return value.trim();
}

function checkLength(value, limit, code, field) {
  if (value.length > limit) throw new PostError(code, 400, field);
}

function normalizeCover(value) {
  if (!value) return null;
  checkLength(value, POST_LIMITS.cover, "CAPA_INVALIDA", "cover_image_url");
  if (value.startsWith("/") && !value.startsWith("//") && !/[\s"'<>\\]/.test(value)) return value;
  try {
    const url = new URL(value);
    if (url.protocol === "https:" || url.protocol === "http:") return value;
  } catch {
    // Falls through to the error below.
  }
  throw new PostError("CAPA_INVALIDA", 400, "cover_image_url");
}

export function parseStatus(value, { allowEmpty = true } = {}) {
  const status = typeof value === "string" ? value.trim().toLowerCase() : "";
  if (!status && allowEmpty) return "draft";
  if (!POST_STATUSES.includes(status)) throw new PostError("STATUS_INVALIDO", 400, "status");
  return status;
}

/**
 * Validates the editor form. Returns the columns to save plus `slug` (when
 * typed, it must already be valid; it is checked for uniqueness later) or
 * `slugBase` (generated from the title, made unique with a suffix).
 * `now` is "YYYY-MM-DD HH:MM:SS" in DB_TIMEZONE.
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

  for (const lang of ["pt", "en"]) {
    checkLength(post[`title_${lang}`], POST_LIMITS.title, "TITULO_LONGO", `title_${lang}`);
    checkLength(post[`excerpt_${lang}`], POST_LIMITS.excerpt, "RESUMO_LONGO", `excerpt_${lang}`);
    checkLength(post[`content_${lang}`], POST_LIMITS.content, "CONTEUDO_LONGO", `content_${lang}`);
  }

  post.status = parseStatus(body.status);
  const problem = postProblem(post);
  if (problem) throw new PostError(problem.code, 400, problem.field);

  // The date is kept for every status: a draft can carry the planned date
  // and an archived post keeps the one it was published with.
  const rawDate = text(body, "published_at");
  let publishedAt = null;
  if (rawDate) {
    publishedAt = parseDateTime(rawDate);
    if (!publishedAt) throw new PostError("DATA_INVALIDA", 400, "published_at");
  }
  post.published_at = post.status === "published" ? publishedAt || now : publishedAt;

  post.cover_image_url = normalizeCover(text(body, "cover_image_url"));

  const typedSlug = text(body, "slug").toLowerCase();
  if (typedSlug) {
    if (!isValidSlug(typedSlug)) throw new PostError("SLUG_INVALIDO", 400, "slug");
    post.slug = typedSlug;
  } else {
    post.slugBase = slugify(post.title_pt || post.title_en);
  }
  return post;
}

/** "-2", "-3"… until the slug is free (the post's own id excluded). */
export async function uniqueSlug(base, isTaken, exceptId = 0) {
  let candidate = base;
  for (let suffix = 2; await isTaken(candidate, exceptId); suffix += 1) {
    if (suffix > 1000) throw new PostError("SLUG_EM_USO", 409, "slug");
    candidate = `${base}-${suffix}`;
  }
  return candidate;
}

/**
 * New status and date for a status action (publish, archive, draft).
 * Publishing checks the post like the editor does and sets the date to now
 * when it is empty.
 */
export function statusChange(post, action, { now }) {
  const status = STATUS_ACTIONS[action];
  if (!status || !Object.hasOwn(STATUS_ACTIONS, action)) throw new PostError("ACAO_INVALIDA", 400, "action");
  const problem = postProblem(post, status);
  if (problem) throw new PostError(problem.code, 400, problem.field);
  return { status, published_at: status === "published" ? post.published_at || now : post.published_at };
}

/** Filters of the admin list: ?status= and ?q= (title or slug). */
export function parseListFilters(query = {}) {
  const status = typeof query.status === "string" && query.status && query.status !== "all"
    ? parseStatus(query.status, { allowEmpty: false })
    : null;
  const q = typeof query.q === "string" ? query.q.trim().slice(0, POST_LIMITS.search) : "";
  return { status, q };
}

/** Positive integer id from the body or query string, or null. */
export function parseId(value) {
  const id = typeof value === "number" ? value : /^\d{1,10}$/.test(String(value ?? "")) ? Number(value) : NaN;
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}
