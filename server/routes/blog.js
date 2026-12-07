import fs from "node:fs";
import { isValidSlug } from "../posts.js";

const SITE_NAME = "Borgonove Tech";

function escapeHtml(value) {
  return String(value ?? "").replace(
    /[&<>"']/g,
    (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char],
  );
}

/** "YYYY-MM-DD HH:MM:SS" at `offset` -> W3C datetime for <lastmod>. */
function toW3c(value, offset) {
  const match = /^(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2}:\d{2})/.exec(String(value ?? ""));
  return match ? `${match[1]}T${match[2]}${offset}` : null;
}

function postHead(post, siteUrl) {
  if (!post) {
    return [
      "<!-- seo:start -->",
      `<title>Artigo não encontrado | ${SITE_NAME}</title>`,
      '<meta name="robots" content="noindex, nofollow" />',
      "<!-- seo:end -->",
    ];
  }
  const title = `${post.title_pt || post.title_en} | ${SITE_NAME}`;
  const description = post.excerpt_pt || post.excerpt_en || "";
  const url = `${siteUrl}/blog/${encodeURIComponent(post.slug)}`;
  let image = String(post.cover_image_url ?? "").trim();
  const imageSize = [];
  if (!image) {
    image = `${siteUrl}/og-image.jpg`;
    imageSize.push('<meta property="og:image:width" content="1200" />', '<meta property="og:image:height" content="630" />');
  } else if (!/^https?:\/\//i.test(image)) {
    image = `${siteUrl}/${image.replace(/^\/+/, "")}`;
  }
  return [
    "<!-- seo:start -->",
    `<title>${escapeHtml(title)}</title>`,
    `<meta name="description" content="${escapeHtml(description)}" />`,
    `<link rel="canonical" href="${escapeHtml(url)}" />`,
    `<meta property="og:title" content="${escapeHtml(title)}" />`,
    `<meta property="og:description" content="${escapeHtml(description)}" />`,
    `<meta property="og:url" content="${escapeHtml(url)}" />`,
    '<meta property="og:type" content="article" />',
    `<meta property="og:image" content="${escapeHtml(image)}" />`,
    ...imageSize,
    `<meta property="og:site_name" content="${SITE_NAME}" />`,
    '<meta property="og:locale" content="pt_BR" />',
    '<meta name="twitter:card" content="summary_large_image" />',
    "<!-- seo:end -->",
  ];
}

/**
 * Public blog: the posts API (same contract as the PHP posts.php), the
 * sitemap of published posts and, when the build exists, /blog/<slug> with
 * the post's meta tags already in <head> for link previews and crawlers.
 */
export default async function blogRoutes(app, options) {
  const { repository, dbNow, timezone, siteUrl = "https://borgonove.tech", indexPath, logError } = options;

  app.all("/api/blog/posts.php", async (request, reply) => {
    if (request.method !== "GET") return reply.code(405).send({ ok: false, error: "METHOD_NOT_ALLOWED" });
    reply.header("Cache-Control", "no-cache");

    const slug = typeof request.query?.slug === "string" ? request.query.slug.trim() : "";
    try {
      if (slug) {
        const post = isValidSlug(slug) ? await repository.findPublishedPostBySlug(slug, dbNow()) : null;
        if (!post) return reply.code(404).send({ ok: false, error: "POST_NAO_ENCONTRADO" });
        return reply.send({ ok: true, post });
      }
      return reply.send({ ok: true, posts: await repository.listPublishedPosts(dbNow()) });
    } catch (error) {
      logError(request, error, "Falha ao listar posts do blog");
      return reply.code(500).send({ ok: false, error: "BLOG_LISTAGEM_ERRO" });
    }
  });

  app.get("/sitemap-blog.xml", async (request, reply) => {
    let posts = [];
    try {
      posts = await repository.listPublishedPosts(dbNow());
      reply.header("Cache-Control", "public, max-age=3600");
    } catch (error) {
      logError(request, error, "Falha ao gerar o sitemap do blog");
      reply.code(503).header("Cache-Control", "no-store");
    }
    const urls = posts.map((post) => {
      const loc = escapeHtml(`${siteUrl}/blog/${encodeURIComponent(post.slug)}`);
      const lastmod = toW3c(post.updated_at || post.published_at || post.created_at, timezone);
      return `  <url><loc>${loc}</loc>${lastmod ? `<lastmod>${lastmod}</lastmod>` : ""}</url>`;
    });
    return reply
      .type("application/xml; charset=utf-8")
      .send(
        `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join("\n")}${urls.length ? "\n" : ""}</urlset>\n`,
      );
  });

  if (!indexPath || !fs.existsSync(indexPath)) return;
  const template = fs.readFileSync(indexPath, "utf8");
  const seoBlock = /<!-- seo:start -->[\s\S]*?<!-- seo:end -->/;

  app.get("/blog/:slug", async (request, reply) => {
    reply.header("Cache-Control", "no-cache").type("text/html; charset=utf-8");
    const { slug } = request.params;
    let post = null;
    if (isValidSlug(slug)) {
      try {
        post = await repository.findPublishedPostBySlug(slug, dbNow());
      } catch (error) {
        // The page still works: the app loads the post itself.
        logError(request, error, "Falha ao buscar o post para as meta tags");
        return reply.send(template);
      }
    }
    if (!post) reply.code(404);
    return reply.send(template.replace(seoBlock, () => postHead(post, siteUrl).join("\n    ")));
  });
}
