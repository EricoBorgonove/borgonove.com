// Runs after `vite build`. Writes, for every known route, a copy of
// dist/index.html whose <head> already carries that route's title,
// description, canonical and Open Graph tags (crawlers and link previews such
// as WhatsApp and LinkedIn do not run JavaScript). Also writes sitemap.xml and
// robots.txt. The server maps /some/path to dist/_routes/some/path.html.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const distDir = path.join(root, "dist");
const routesDir = path.join(distDir, "_routes");
const SEO_BLOCK = /<!-- seo:start -->[\s\S]*?<!-- seo:end -->/;

function fail(message) {
  console.error(`[seo] ${message}`);
  process.exit(1);
}

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function escapeXml(value) {
  return escapeHtml(value).replace(/'/g, "&apos;");
}

async function loadModules() {
  const server = await createServer({
    root,
    configFile: path.join(root, "vite.config.js"),
    logLevel: "error",
    appType: "custom",
    server: { middlewareMode: true, hmr: false, ws: false },
  });
  try {
    const load = (file) => server.ssrLoadModule(file);
    const [seo, topics, tables, exercises, aulas, articles, analise, pandas] = await Promise.all([
      load("/src/seo/routeMeta.js"),
      load("/src/data/postgresqlTopics.js"),
      load("/src/data/postgresqlTables.js"),
      load("/src/data/postgresqlExercises.js"),
      load("/src/data/arquiteturaSoftwareAulas.js"),
      load("/src/data/arquiteturaSoftwareArticles.js"),
      load("/src/data/analiseDadosColecoes.js"),
      load("/src/data/pandasPracticalExercises.js"),
    ]);
    return { seo, topics, tables, exercises, aulas, articles, analise, pandas };
  } finally {
    await server.close();
  }
}

function pickPt(value) {
  return typeof value === "object" && value !== null ? value.pt ?? value.en : value;
}

function dynamicPages({ topics, tables, exercises, aulas, articles, analise, pandas }) {
  const pages = {};
  const add = (pagePath, title, description, type) => {
    pages[pagePath] = { pt: { title, description, type } };
  };

  for (const topic of topics.postgresqlTopics) {
    add(`/disciplinas/postgresql/${topic.slug}`, `PostgreSQL: ${topic.title}`, topic.summary);
  }
  for (const table of tables.postgresqlTables) {
    add(`/disciplinas/postgresql/material-apoio/${table.slug}`, `PostgreSQL: ${table.title}`, table.summary);
  }
  for (const list of exercises.postgresqlExerciseLists) {
    add(`/disciplinas/postgresql/exercicios/${list.slug}`, `PostgreSQL: Lista ${list.title}`, list.summary);
    for (const block of list.blocks) {
      add(
        `/disciplinas/postgresql/exercicios/${list.slug}/${block.slug}`,
        `${block.title} | Lista ${list.title}`,
        block.summary,
      );
    }
  }
  for (const aula of aulas.arquiteturaSoftwareAulas) {
    add(`/disciplinas/arquitetura-software/${aula.slug}`, aula.title, aula.summary, "article");
  }
  for (const article of articles.arquiteturaSoftwareArticles) {
    add(`/disciplinas/arquitetura-software-techplay/${article.slug}`, article.title, article.summary, "article");
  }
  for (const collection of analise.analiseDadosColecoes) {
    add(`/disciplinas/analise-dados/${collection.slug}`, collection.title, collection.description);
  }
  for (const exercise of pandas.pandasPracticalExercises) {
    add(
      `/disciplinas/python-pandas/listas-exercicios/${exercise.slug}`,
      `Pandas: ${pickPt(exercise.title)}`,
      pickPt(exercise.description),
    );
  }
  return pages;
}

function renderHead(seo, meta, pagePath) {
  const title = seo.formatTitle(meta);
  const url = seo.absoluteUrl(pagePath);
  const image = seo.absoluteUrl(seo.DEFAULT_IMAGE);
  const description = meta.description ?? "";
  return [
    "<!-- seo:start -->",
    `<title>${escapeHtml(title)}</title>`,
    `<meta name="description" content="${escapeHtml(description)}" />`,
    `<link rel="canonical" href="${escapeHtml(url)}" />`,
    `<meta property="og:title" content="${escapeHtml(title)}" />`,
    `<meta property="og:description" content="${escapeHtml(description)}" />`,
    `<meta property="og:url" content="${escapeHtml(url)}" />`,
    `<meta property="og:type" content="${meta.type === "article" ? "article" : "website"}" />`,
    `<meta property="og:image" content="${escapeHtml(image)}" />`,
    `<meta property="og:image:width" content="1200" />`,
    `<meta property="og:image:height" content="630" />`,
    `<meta property="og:site_name" content="${escapeHtml(seo.SITE_NAME)}" />`,
    `<meta property="og:locale" content="pt_BR" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    "<!-- seo:end -->",
  ].join("\n    ");
}

const indexPath = path.join(distDir, "index.html");
if (!fs.existsSync(indexPath)) fail("dist/index.html was not found. Run vite build first.");
const template = fs.readFileSync(indexPath, "utf8");
if (!SEO_BLOCK.test(template)) fail("index.html is missing the <!-- seo:start --> ... <!-- seo:end --> block.");

const modules = await loadModules();
const { seo } = modules;
const ptLocale = JSON.parse(fs.readFileSync(path.join(root, "src/locales/pt/common.json"), "utf8"));
const enLocale = JSON.parse(fs.readFileSync(path.join(root, "src/locales/en/common.json"), "utf8"));
const staticPages = seo.createRouteMeta(ptLocale, enLocale);
const pages = { ...staticPages, ...dynamicPages(modules) };
const paths = seo.listIndexablePaths(pages).sort();
const sitemapPaths = seo.listSitemapPaths(pages).sort();

fs.rmSync(routesDir, { recursive: true, force: true });
let written = 0;
for (const pagePath of paths) {
  // dist/index.html stays generic: it is also the fallback for blog posts
  // and unknown URLs, so it must not claim the home page as canonical.
  if (pagePath === "/") continue;
  const html = template.replace(SEO_BLOCK, renderHead(seo, pages[pagePath].pt, pagePath));
  const target = path.join(routesDir, `${pagePath.slice(1)}.html`);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, html);
  written += 1;
}

const sitemap = [
  '<?xml version="1.0" encoding="UTF-8"?>',
  '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
  ...sitemapPaths.map((pagePath) => `  <url><loc>${escapeXml(seo.absoluteUrl(pagePath))}</loc></url>`),
  "</urlset>",
  "",
].join("\n");
fs.writeFileSync(path.join(distDir, "sitemap.xml"), sitemap);

const robots = [
  "User-agent: *",
  "Allow: /",
  "Disallow: /admin",
  "Disallow: /_routes/",
  "",
  `Sitemap: ${seo.SITE_URL}/sitemap.xml`,
  "",
].join("\n");
fs.writeFileSync(path.join(distDir, "robots.txt"), robots);

console.log(`[seo] ${written} route heads, sitemap.xml (${sitemapPaths.length} URLs) and robots.txt written.`);
