// Integration test against a real MariaDB/MySQL. Skipped unless TEST_DB_NAME
// is set (and contains "test", because it drops the blog tables):
//
//   docker run -d --rm --name blog-db -p 127.0.0.1:33306:3306 \
//     -e MARIADB_ROOT_PASSWORD=root -e MARIADB_DATABASE=borgonove_test \
//     -e MARIADB_USER=site -e MARIADB_PASSWORD=site mariadb:11
//   TEST_DB_PORT=33306 TEST_DB_NAME=borgonove_test TEST_DB_USER=site \
//     TEST_DB_PASSWORD=site node --test tests/mariadb.test.mjs
import assert from "node:assert/strict";
import fs from "node:fs";
import { after, before, describe, test } from "node:test";
import mysql from "mysql2/promise";
import { buildApp } from "../server/app.js";
import { createPool, createRepository, migrate, readDbConfig } from "../server/db.js";

const env = process.env;
const enabled = Boolean(env.TEST_DB_NAME?.includes("test"));
const ORIGIN = "https://borgonove.tech";

describe("MariaDB: migração, importação do dump da HostGator e API", { skip: !enabled && "defina TEST_DB_NAME" }, () => {
  let config;
  let pool;
  let app;

  before(async () => {
    config = readDbConfig({
      DB_HOST: env.TEST_DB_HOST || "127.0.0.1",
      DB_PORT: env.TEST_DB_PORT || "3306",
      DB_NAME: env.TEST_DB_NAME,
      DB_USER: env.TEST_DB_USER,
      DB_PASSWORD: env.TEST_DB_PASSWORD,
    });
    pool = createPool(config);
    await pool.query("DROP TABLE IF EXISTS admin_sessions, blog_posts, admin_users");
  });

  after(async () => {
    await app?.close();
    await pool?.end();
  });

  test("db:migrate cria as tabelas e pode rodar de novo", async () => {
    assert.equal(await migrate(pool), 3);
    assert.equal(await migrate(pool), 3);
    const [tables] = await pool.query("SHOW TABLES");
    assert.deepEqual(tables.map((row) => Object.values(row)[0]).sort(), ["admin_sessions", "admin_users", "blog_posts"]);
  });

  test("importa o dump (só dados) exportado pelo phpMyAdmin", async () => {
    const importer = await mysql.createConnection({
      host: config.host,
      port: config.port,
      user: config.user,
      password: config.password,
      database: config.database,
      multipleStatements: true,
    });
    await importer.query(fs.readFileSync(new URL("./fixtures/hostgator-dump.sql", import.meta.url), "utf8"));
    await importer.end();

    const [[counts]] = await pool.query(
      "SELECT (SELECT COUNT(*) FROM admin_users) AS users, (SELECT COUNT(*) FROM blog_posts) AS posts",
    );
    assert.deepEqual({ users: Number(counts.users), posts: Number(counts.posts) }, { users: 2, posts: 3 });
    // Migrating after the import changes nothing.
    await migrate(pool);
    const [[again]] = await pool.query("SELECT COUNT(*) AS posts FROM blog_posts");
    assert.equal(Number(again.posts), 3);
  });

  test("o site funciona com os dados importados", async () => {
    app = await buildApp({ repository: createRepository(pool), dbTimezone: config.timezone, logger: false });
    const headers = { host: "borgonove.tech", origin: ORIGIN, "content-type": "application/json" };

    const list = (await app.inject("/api/blog/posts.php")).json();
    assert.deepEqual(
      list.posts.map((post) => post.slug),
      ["arquitetura-em-camadas", "bem-vindo-ao-blog-tech"],
    );
    const [newest] = list.posts;
    assert.equal(newest.published_at, "2026-05-02 09:30:00");
    // TIMESTAMP exported in UTC (SET time_zone = "+00:00") reads back in -03:00.
    assert.equal(newest.updated_at, "2026-05-02 09:30:00");
    assert.equal(newest.content_pt.split(/\n{2,}/).length, 2);
    assert.match(newest.content_pt, /ação, coração, código/);

    const sitemap = (await app.inject("/sitemap-blog.xml")).body;
    assert.match(sitemap, /blog\/bem-vindo-ao-blog-tech<\/loc><lastmod>2026-03-12T18:15:00-03:00/);
    assert.doesNotMatch(sitemap, /rascunho-ideias/);

    // The imported PHP hash ($2y$) logs in; the inactive user does not.
    const loginAs = (username) =>
      app.inject({
        method: "POST",
        url: "/api/admin/login.php",
        headers,
        payload: { username, password: "senha-de-teste-do-php" },
      });
    assert.equal((await loginAs("ex-colaborador")).statusCode, 401);
    const login = await loginAs("admin-hostgator");
    assert.equal(login.statusCode, 200);
    const { csrfToken } = login.json();
    const cookie = login.headers["set-cookie"].split(";")[0];
    const admin = { ...headers, cookie, "x-csrf-token": csrfToken };

    const created = await app.inject({
      method: "POST",
      url: "/api/admin/blog/posts.php",
      headers: admin,
      payload: { title_pt: "Outro post", slug: "Arquitetura em Camadas", content_pt: "Novo", status: "published" },
    });
    assert.equal(created.statusCode, 201);
    const { id } = created.json();
    const [[saved]] = await pool.query("SELECT slug, status, published_at FROM blog_posts WHERE id = ?", [id]);
    assert.equal(saved.slug, "arquitetura-em-camadas-2");
    assert.match(saved.published_at, /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/);
    assert.equal((await app.inject("/api/blog/posts.php?slug=arquitetura-em-camadas-2")).statusCode, 200);

    const updated = await app.inject({
      method: "PUT",
      url: "/api/admin/blog/posts.php",
      headers: admin,
      payload: { id, title_pt: "Rascunho", content_pt: "Novo", status: "draft", slug: "arquitetura-em-camadas-2" },
    });
    assert.equal(updated.statusCode, 200);
    assert.equal((await app.inject("/api/blog/posts.php?slug=arquitetura-em-camadas-2")).statusCode, 404);

    const removed = await app.inject({ method: "DELETE", url: `/api/admin/blog/posts.php?id=${id}`, headers: admin });
    assert.deepEqual(removed.json(), { ok: true, deleted: true });

    const [[sessions]] = await pool.query("SELECT COUNT(*) AS total FROM admin_sessions");
    assert.equal(Number(sessions.total), 1);
    const logout = await app.inject({ method: "POST", url: "/api/admin/logout.php", headers: admin });
    assert.equal(logout.statusCode, 200);
    const [[left]] = await pool.query("SELECT COUNT(*) AS total FROM admin_sessions");
    assert.equal(Number(left.total), 0);
  });
});
