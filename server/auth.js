import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import bcrypt from "bcryptjs";

export const SESSION_COOKIE = "borgonove_admin";
// The cookie only travels to the admin API, never to the public pages.
export const SESSION_COOKIE_PATH = "/api/admin";
export const BCRYPT_COST = 12;
// bcrypt ignores everything after 72 bytes.
export const PASSWORD_MAX_BYTES = 72;

/**
 * PHP's password_hash() writes "$2y$" hashes. They are the same algorithm
 * as "$2b$", which is the prefix bcrypt libraries expect.
 */
export function normalizeBcryptHash(hash) {
  return typeof hash === "string" && hash.startsWith("$2y$") ? `$2b$${hash.slice(4)}` : hash;
}

export const PASSWORD_MIN_LENGTH = 12;

/** Rules for a new admin password; returns the problem or null. */
export function checkNewPassword(password) {
  if (typeof password !== "string" || password.length < PASSWORD_MIN_LENGTH) {
    return `A senha precisa de pelo menos ${PASSWORD_MIN_LENGTH} caracteres.`;
  }
  if (Buffer.byteLength(password) > PASSWORD_MAX_BYTES) {
    return `A senha pode ter no máximo ${PASSWORD_MAX_BYTES} bytes.`;
  }
  return null;
}

export async function hashPassword(password) {
  return bcrypt.hash(password, BCRYPT_COST);
}

export async function verifyPassword(password, hash) {
  const normalized = normalizeBcryptHash(hash);
  if (typeof password !== "string" || !/^\$2[ab]\$\d{2}\$[./A-Za-z0-9]{53}$/.test(normalized ?? "")) return false;
  return bcrypt.compare(password, normalized);
}

// Compared against when the user does not exist, so both cases take as long.
let dummyHash;
export async function burnPasswordCheck(password) {
  dummyHash ??= await bcrypt.hash(randomBytes(16).toString("hex"), BCRYPT_COST);
  await bcrypt.compare(String(password ?? ""), dummyHash);
  return false;
}

export function randomToken(bytes = 32) {
  return randomBytes(bytes).toString("base64url");
}

export function hashToken(token) {
  return createHash("sha256").update(token).digest("hex");
}

export function safeEqual(a, b) {
  if (typeof a !== "string" || typeof b !== "string") return false;
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

/**
 * Counts failed logins per key (IP, username). After `limit` failures the
 * key is blocked until the window that started with the first failure ends.
 */
export function createLoginThrottle({ limit = 5, windowMs = 15 * 60 * 1000, now = Date.now } = {}) {
  const failures = new Map();

  function entry(key) {
    const current = failures.get(key);
    if (current && current.resetAt <= now()) {
      failures.delete(key);
      return null;
    }
    return current ?? null;
  }

  return {
    isBlocked(key) {
      return (entry(key)?.count ?? 0) >= limit;
    },
    fail(key) {
      const current = entry(key);
      if (current) current.count += 1;
      else failures.set(key, { count: 1, resetAt: now() + windowMs });
      if (failures.size > 10_000) {
        for (const [name, value] of failures) if (value.resetAt <= now()) failures.delete(name);
      }
    },
    clear(key) {
      failures.delete(key);
    },
  };
}

/**
 * Admin sessions kept in the database, so they survive a redeploy. The
 * cookie holds a random token; the table stores its SHA-256.
 */
export function createSessionStore({
  repository,
  now = Date.now,
  // Ends after 2 hours without requests, or 12 hours after the login.
  idleMs = 2 * 60 * 60 * 1000,
  absoluteMs = 12 * 60 * 60 * 1000,
}) {
  return {
    absoluteMs,

    async create(userId) {
      const token = randomToken();
      const csrfToken = randomToken();
      const createdAtMs = now();
      await repository.deleteExpiredSessions({ nowMs: createdAtMs, idleCutoffMs: createdAtMs - idleMs });
      await repository.createSession({
        idHash: hashToken(token),
        userId,
        csrfToken,
        createdAtMs,
        expiresAtMs: createdAtMs + absoluteMs,
      });
      return { token, csrfToken };
    },

    /** The live session for this cookie value, or null. */
    async read(token) {
      if (typeof token !== "string" || token.length < 20 || token.length > 100) return null;
      const idHash = hashToken(token);
      const session = await repository.findSession(idHash);
      if (!session) return null;

      const current = now();
      const expired = session.expires_at_ms <= current || session.last_seen_ms + idleMs <= current;
      if (expired || Number(session.is_active) !== 1) {
        await repository.deleteSession(idHash);
        return null;
      }
      // One write per minute is enough to keep the idle timer.
      if (current - session.last_seen_ms > 60_000) await repository.touchSession(idHash, current);

      return {
        idHash,
        csrfToken: session.csrf_token,
        user: { id: Number(session.user_id), username: session.username, displayName: session.display_name },
      };
    },

    async destroy(token) {
      if (typeof token === "string" && token) await repository.deleteSession(hashToken(token));
    },
  };
}
