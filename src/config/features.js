// Blog and admin links in the menu, mobile menu and search. Their API runs
// in the Node server (server/routes/blog.js, server/routes/admin.js) with
// MariaDB. Turning a flag off hides the links; the routes keep working.
export const BLOG_ENABLED = true;
export const ADMIN_ENABLED = true;
