// Sections that depend on the PHP API (public/api/blog, public/api/admin).
// The production server (server/) is Node and does not run PHP, so these stay
// hidden from menus, search and the sitemap until they are migrated.
// The routes still exist; turning a flag on brings the links back.
export const BLOG_ENABLED = false;
export const ADMIN_ENABLED = false;
