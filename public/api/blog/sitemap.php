<?php
declare(strict_types=1);

// Sitemap of published blog posts, listed in robots.txt next to /sitemap.xml.
require_once dirname(__DIR__) . '/_lib/db.php';

const BLOG_SITE_URL = 'https://borgonove.tech';

header('Content-Type: application/xml; charset=utf-8');
header('Cache-Control: public, max-age=3600');

$posts = [];
try {
  $pdo = db_connect();
  $statement = $pdo->query(
    "SELECT slug, updated_at
    FROM blog_posts
    WHERE status = 'published'
      AND (published_at IS NULL OR published_at <= NOW())
    ORDER BY COALESCE(published_at, created_at) DESC, id DESC"
  );
  $posts = $statement->fetchAll();
} catch (Throwable $exception) {
  http_response_code(503);
}

$escape = static fn (string $value): string => htmlspecialchars($value, ENT_XML1 | ENT_QUOTES, 'UTF-8');

echo '<?xml version="1.0" encoding="UTF-8"?>' . "\n";
echo '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' . "\n";
foreach ($posts as $post) {
  $loc = $escape(BLOG_SITE_URL . '/blog/' . rawurlencode((string) $post['slug']));
  $lastmod = '';
  if (!empty($post['updated_at'])) {
    $time = strtotime((string) $post['updated_at']);
    if ($time !== false) {
      $lastmod = '<lastmod>' . gmdate('Y-m-d', $time) . '</lastmod>';
    }
  }
  echo "  <url><loc>{$loc}</loc>{$lastmod}</url>\n";
}
echo "</urlset>\n";
