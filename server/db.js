import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import mysql from "mysql2/promise";

export const SCHEMA_PATH = path.join(path.dirname(fileURLToPath(import.meta.url)), "sql", "schema.sql");

const OFFSET_PATTERN = /^[+-](?:0\d|1[0-4]):[0-5]\d$/;

/**
 * Reads the database settings (DB_HOST, DB_PORT, DB_NAME, DB_USER,
 * DB_PASSWORD, DB_TIMEZONE). `configured` is false while DB_NAME or DB_USER
 * is missing: the blog and admin then answer with their error codes.
 */
export function readDbConfig(env = process.env) {
  const timezone = env.DB_TIMEZONE || "-03:00";
  if (!OFFSET_PATTERN.test(timezone)) {
    throw new Error("DB_TIMEZONE deve ser um deslocamento como -03:00");
  }
  const config = {
    host: env.DB_HOST || "localhost",
    port: Number(env.DB_PORT || 3306),
    database: env.DB_NAME || "",
    user: env.DB_USER || "",
    password: env.DB_PASSWORD || "",
    // Post dates are stored without a zone (as the PHP version did) and read
    // as Brasília time. The same offset is used for MySQL NOW() and defaults.
    timezone,
  };
  return { ...config, configured: Boolean(config.database && config.user) };
}

/** Pool with prepared statements; dates come back as "YYYY-MM-DD HH:MM:SS". */
export function createPool(config) {
  const pool = mysql.createPool({
    host: config.host,
    port: config.port,
    database: config.database,
    user: config.user,
    password: config.password,
    charset: "utf8mb4_unicode_ci",
    dateStrings: true,
    timezone: config.timezone,
    connectionLimit: 5,
    waitForConnections: true,
    enableKeepAlive: true,
    connectTimeout: 10_000,
  });
  // TIMESTAMP defaults and NOW() follow the session zone.
  pool.pool.on("connection", (connection) => {
    connection.query("SET time_zone = ?", [config.timezone]);
  });
  return pool;
}

/** Splits the schema file into statements (it has no ";" inside strings). */
export function schemaStatements(sql = fs.readFileSync(SCHEMA_PATH, "utf8")) {
  return sql
    .split("\n")
    .filter((line) => !line.trim().startsWith("--"))
    .join("\n")
    .split(";")
    .map((statement) => statement.trim())
    .filter(Boolean);
}

const STATUS_ENUM = "ENUM('draft', 'published', 'archived')";

/**
 * Changes for databases created by an older schema.sql. Each one checks
 * whether it is still needed, so running them again does nothing.
 */
export const MIGRATIONS = [
  {
    name: "blog_posts.status aceita archived",
    async needed(pool) {
      const [columns] = await pool.query(
        `SELECT COLUMN_TYPE AS type FROM information_schema.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'blog_posts' AND COLUMN_NAME = 'status'`,
      );
      return columns.length > 0 && !String(columns[0].type).includes("'archived'");
    },
    sql: `ALTER TABLE blog_posts MODIFY status ${STATUS_ENUM} NOT NULL DEFAULT 'draft'`,
  },
];

/**
 * Creates the missing tables, then applies the pending migrations. Safe to
 * run any number of times. Returns how many statements ran and which
 * migrations were applied.
 */
export async function migrate(pool) {
  const statements = schemaStatements();
  for (const statement of statements) {
    await pool.query(statement);
  }
  const applied = [];
  for (const migration of MIGRATIONS) {
    if (await migration.needed(pool)) {
      await pool.query(migration.sql);
      applied.push(migration.name);
    }
  }
  return { statements: statements.length, applied };
}

const POST_COLUMNS = `id, slug, title_pt, title_en, excerpt_pt, excerpt_en, content_pt, content_en,
  cover_image_url, status, published_at, created_at, updated_at`;

const PUBLISHED = "status = 'published' AND (published_at IS NULL OR published_at <= ?)";

const WRITABLE = [
  "slug",
  "title_pt",
  "title_en",
  "excerpt_pt",
  "excerpt_en",
  "content_pt",
  "content_en",
  "cover_image_url",
  "status",
  "published_at",
];

/**
 * Every query the blog and admin need. `now` arguments are
 * "YYYY-MM-DD HH:MM:SS" in DB_TIMEZONE, so tests can fix the clock.
 * tests/helpers/memoryRepository.mjs implements the same interface.
 */
export function createRepository(pool) {
  async function rows(sql, params = []) {
    const [result] = await pool.execute(sql, params);
    return result;
  }

  return {
    async findUserByUsername(username) {
      const [user] = await rows(
        "SELECT id, username, display_name, password_hash, is_active FROM admin_users WHERE username = ? LIMIT 1",
        [username],
      );
      return user ?? null;
    },

    async findUserById(id) {
      const [user] = await rows(
        "SELECT id, username, display_name, password_hash, is_active FROM admin_users WHERE id = ? LIMIT 1",
        [id],
      );
      return user ?? null;
    },

    /** Creates the user, or changes the password and name of an existing one. */
    async saveUser({ username, displayName, passwordHash }) {
      const result = await rows(
        `INSERT INTO admin_users (username, display_name, password_hash, is_active) VALUES (?, ?, ?, 1)
        ON DUPLICATE KEY UPDATE display_name = VALUES(display_name), password_hash = VALUES(password_hash), is_active = 1`,
        [username, displayName, passwordHash],
      );
      return result.affectedRows === 1 ? "created" : "updated";
    },

    async createSession({ idHash, userId, csrfToken, createdAtMs, expiresAtMs }) {
      await rows(
        `INSERT INTO admin_sessions (id_hash, user_id, csrf_token, created_at_ms, last_seen_ms, expires_at_ms)
        VALUES (?, ?, ?, ?, ?, ?)`,
        [idHash, userId, csrfToken, createdAtMs, createdAtMs, expiresAtMs],
      );
    },

    async findSession(idHash) {
      const [session] = await rows(
        `SELECT s.id_hash, s.user_id, s.csrf_token, s.created_at_ms, s.last_seen_ms, s.expires_at_ms,
          u.username, u.display_name, u.is_active
        FROM admin_sessions s JOIN admin_users u ON u.id = s.user_id
        WHERE s.id_hash = ? LIMIT 1`,
        [idHash],
      );
      if (!session) return null;
      return {
        ...session,
        created_at_ms: Number(session.created_at_ms),
        last_seen_ms: Number(session.last_seen_ms),
        expires_at_ms: Number(session.expires_at_ms),
      };
    },

    async touchSession(idHash, lastSeenMs) {
      await rows("UPDATE admin_sessions SET last_seen_ms = ? WHERE id_hash = ?", [lastSeenMs, idHash]);
    },

    async deleteSession(idHash) {
      await rows("DELETE FROM admin_sessions WHERE id_hash = ?", [idHash]);
    },

    async deleteUserSessions(userId) {
      await rows("DELETE FROM admin_sessions WHERE user_id = ?", [userId]);
    },

    async deleteExpiredSessions({ nowMs, idleCutoffMs }) {
      await rows("DELETE FROM admin_sessions WHERE expires_at_ms <= ? OR last_seen_ms <= ?", [nowMs, idleCutoffMs]);
    },

    async listPublishedPosts(now) {
      return rows(
        `SELECT ${POST_COLUMNS} FROM blog_posts WHERE ${PUBLISHED}
        ORDER BY COALESCE(published_at, created_at) DESC, id DESC`,
        [now],
      );
    },

    async findPublishedPostBySlug(slug, now) {
      const [post] = await rows(`SELECT ${POST_COLUMNS} FROM blog_posts WHERE slug = ? AND ${PUBLISHED} LIMIT 1`, [
        slug,
        now,
      ]);
      return post ?? null;
    },

    /** Admin list, newest first. `status` and `q` (title or slug) are optional. */
    async listAllPosts({ status = null, q = "" } = {}) {
      const where = [];
      const params = [];
      if (status) {
        where.push("status = ?");
        params.push(status);
      }
      if (q) {
        const like = `%${q.replace(/[\\%_]/g, "\\$&")}%`;
        where.push("(title_pt LIKE ? OR title_en LIKE ? OR slug LIKE ?)");
        params.push(like, like, like);
      }
      return rows(
        `SELECT ${POST_COLUMNS} FROM blog_posts ${where.length ? `WHERE ${where.join(" AND ")}` : ""}
        ORDER BY COALESCE(published_at, created_at) DESC, id DESC`,
        params,
      );
    },

    async setPostStatus(id, { status, published_at }) {
      await rows("UPDATE blog_posts SET status = ?, published_at = ? WHERE id = ?", [status, published_at, id]);
    },

    async findPostById(id) {
      const [post] = await rows(`SELECT ${POST_COLUMNS} FROM blog_posts WHERE id = ? LIMIT 1`, [id]);
      return post ?? null;
    },

    async slugTaken(slug, exceptId = 0) {
      const [row] = await rows("SELECT id FROM blog_posts WHERE slug = ? AND id <> ? LIMIT 1", [slug, exceptId]);
      return Boolean(row);
    },

    async insertPost(post) {
      const result = await rows(
        `INSERT INTO blog_posts (${WRITABLE.join(", ")}) VALUES (${WRITABLE.map(() => "?").join(", ")})`,
        WRITABLE.map((column) => post[column]),
      );
      return result.insertId;
    },

    async updatePost(id, post) {
      await rows(`UPDATE blog_posts SET ${WRITABLE.map((column) => `${column} = ?`).join(", ")} WHERE id = ?`, [
        ...WRITABLE.map((column) => post[column]),
        id,
      ]);
    },

    async deletePost(id) {
      const result = await rows("DELETE FROM blog_posts WHERE id = ?", [id]);
      return result.affectedRows > 0;
    },
  };
}

/** Stand-in used while DB_NAME/DB_USER are not set: every call fails. */
export function unavailableRepository() {
  return new Proxy(
    {},
    {
      // "then" stays undefined so the object is not mistaken for a promise.
      get: (target, name) =>
        name === "then"
          ? undefined
          : async () => {
              throw new Error("DB_CONFIG_INCOMPLETA");
            },
    },
  );
}
