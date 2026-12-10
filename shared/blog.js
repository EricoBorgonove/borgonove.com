// Blog post rules shared by the admin screens (src/pages/AdminBlog*.jsx) and
// the API (server/posts.js), so both sides validate the same way.
// Plain JavaScript with no dependencies: it runs in Vite and in Node.

// "archived" posts leave the public blog but stay in the admin.
export const POST_STATUSES = ["draft", "published", "archived"];

// Actions of POST /api/admin/blog/status.php and the status they lead to.
export const STATUS_ACTIONS = { publish: "published", archive: "archived", draft: "draft" };

export const POST_LIMITS = {
  slug: 180,
  title: 255,
  excerpt: 2000,
  content: 200_000,
  cover: 600,
  search: 100,
};

const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
// Room for the "-2", "-3"... suffix of automatic slugs.
const AUTO_SLUG_LENGTH = POST_LIMITS.slug - 10;

/** Same result as the old PHP api_slugify: ASCII, lowercase, words joined by "-". */
export function slugify(value, { fallback = "post" } = {}) {
  const slug = String(value ?? "")
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, AUTO_SLUG_LENGTH)
    .replace(/-+$/, "");
  return slug || fallback;
}

export function isValidSlug(value) {
  return typeof value === "string" && value.length <= POST_LIMITS.slug && SLUG_PATTERN.test(value);
}

/** Plain-text content: paragraphs are separated by a blank line. */
export function splitParagraphs(content) {
  return String(content ?? "")
    .split(/\n\s*\n/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean);
}

/**
 * Checks done before saving or changing the status of a post. Returns the
 * first problem as { code, field }, or null. A draft only needs a title;
 * publishing also needs content.
 */
export function postProblem(post, status = post.status) {
  const title = String(post.title_pt ?? "").trim() || String(post.title_en ?? "").trim();
  if (!title) return { code: "TITULO_OBRIGATORIO", field: "title_pt" };
  if (status === "published") {
    const content = String(post.content_pt ?? "").trim() || String(post.content_en ?? "").trim();
    if (!content) return { code: "CONTEUDO_OBRIGATORIO", field: "content_pt" };
  }
  return null;
}
