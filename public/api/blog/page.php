<?php
declare(strict_types=1);

// Serves the SPA shell for /blog/<slug> with the post's title, description,
// canonical and Open Graph tags already in <head>, so link previews
// (WhatsApp, LinkedIn) and crawlers see the post without running JavaScript.
// .htaccess rewrites /blog/<slug> here; the React app then takes over.
require_once dirname(__DIR__) . '/_lib/db.php';

const BLOG_PAGE_SITE_URL = 'https://borgonove.tech';
const BLOG_PAGE_SITE_NAME = 'Borgonove Tech';

$indexPath = dirname(__DIR__, 2) . '/index.html';
$template = is_file($indexPath) ? (string) file_get_contents($indexPath) : '';

header('Content-Type: text/html; charset=utf-8');
header('Cache-Control: no-cache, no-store, must-revalidate');

if ($template === '') {
  http_response_code(500);
  exit;
}

$slug = trim((string) ($_GET['slug'] ?? ''));
$post = null;
if ($slug !== '' && preg_match('/^[a-z0-9][a-z0-9-]{0,179}$/', $slug) === 1) {
  try {
    $pdo = db_connect();
    $statement = $pdo->prepare(
      "SELECT slug, title_pt, excerpt_pt, cover_image_url
      FROM blog_posts
      WHERE slug = :slug
        AND status = 'published'
        AND (published_at IS NULL OR published_at <= NOW())
      LIMIT 1"
    );
    $statement->execute(['slug' => $slug]);
    $post = $statement->fetch() ?: null;
  } catch (Throwable $exception) {
    // Fall through: the SPA shell still renders and loads the post itself.
    echo $template;
    exit;
  }
}

$escape = static fn (?string $value): string => htmlspecialchars((string) $value, ENT_QUOTES | ENT_HTML5, 'UTF-8');

if ($post === null) {
  http_response_code(404);
  $head = implode("\n    ", [
    '<!-- seo:start -->',
    '<title>Artigo não encontrado | ' . BLOG_PAGE_SITE_NAME . '</title>',
    '<meta name="robots" content="noindex, nofollow" />',
    '<!-- seo:end -->',
  ]);
} else {
  $title = $post['title_pt'] . ' | ' . BLOG_PAGE_SITE_NAME;
  $description = (string) ($post['excerpt_pt'] ?? '');
  $url = BLOG_PAGE_SITE_URL . '/blog/' . rawurlencode((string) $post['slug']);
  $image = trim((string) ($post['cover_image_url'] ?? ''));
  $imageTags = [];
  if ($image === '') {
    $image = BLOG_PAGE_SITE_URL . '/og-image.jpg';
    $imageTags = ['<meta property="og:image:width" content="1200" />', '<meta property="og:image:height" content="630" />'];
  } elseif (preg_match('#^https?://#i', $image) !== 1) {
    $image = BLOG_PAGE_SITE_URL . '/' . ltrim($image, '/');
  }

  $head = implode("\n    ", [
    '<!-- seo:start -->',
    '<title>' . $escape($title) . '</title>',
    '<meta name="description" content="' . $escape($description) . '" />',
    '<link rel="canonical" href="' . $escape($url) . '" />',
    '<meta property="og:title" content="' . $escape($title) . '" />',
    '<meta property="og:description" content="' . $escape($description) . '" />',
    '<meta property="og:url" content="' . $escape($url) . '" />',
    '<meta property="og:type" content="article" />',
    '<meta property="og:image" content="' . $escape($image) . '" />',
    ...$imageTags,
    '<meta property="og:site_name" content="' . BLOG_PAGE_SITE_NAME . '" />',
    '<meta property="og:locale" content="pt_BR" />',
    '<meta name="twitter:card" content="summary_large_image" />',
    '<!-- seo:end -->',
  ]);
}

echo preg_replace('/<!-- seo:start -->.*?<!-- seo:end -->/s', $head, $template, 1);
