import fastifyCookie from "@fastify/cookie";
import {
  burnPasswordCheck,
  createLoginThrottle,
  createSessionStore,
  safeEqual,
  SESSION_COOKIE,
  SESSION_COOKIE_PATH,
  verifyPassword,
} from "../auth.js";
import { normalizePostInput, parseId, parseListFilters, PostError, statusChange, uniqueSlug } from "../posts.js";
import { isAllowedOrigin } from "../security.js";

const MUTATING = new Set(["POST", "PUT", "PATCH", "DELETE"]);
const CSRF_HEADER = "x-csrf-token";
// Two languages of up to 200k characters each, with room for UTF-8.
const POST_BODY_LIMIT = 2 * 1024 * 1024;

function wait(ms) {
  return ms > 0 ? new Promise((resolve) => setTimeout(resolve, ms)) : Promise.resolve();
}

function fail(reply, status, error, field) {
  return reply.code(status).send(field ? { ok: false, error, field } : { ok: false, error });
}

/**
 * Admin API, same URLs and responses as the PHP version it replaces:
 * /api/admin/login.php, logout.php, session.php and blog/posts.php.
 *
 * Changes that alter data must come from the site itself (Origin/Referer)
 * and, once logged in, carry the session's token in X-CSRF-Token.
 */
export default async function adminRoutes(app, options) {
  const {
    repository,
    production = false,
    allowedOrigins = [],
    dbNow,
    now = Date.now,
    loginLimit = { limit: 5, windowMs: 15 * 60 * 1000 },
    // Slows down password guessing, as the PHP version did (250 ms).
    loginFailureDelayMs = 250,
    session: sessionOptions = {},
    logError,
  } = options;

  await app.register(fastifyCookie);

  // A DELETE may carry "Content-Type: application/json" with no body; the
  // PHP API accepted that. Fastify's own parser (with its prototype
  // poisoning protection) still handles every non-empty body.
  const parseJson = app.getDefaultJsonParser("error", "error");
  app.removeContentTypeParser("application/json");
  app.addContentTypeParser("application/json", { parseAs: "string" }, (request, body, done) =>
    body === "" ? done(null, {}) : parseJson(request, body, done),
  );

  const sessions = createSessionStore({ repository, now, ...sessionOptions });
  const ipThrottle = createLoginThrottle({ ...loginLimit, now });
  const userThrottle = createLoginThrottle({ ...loginLimit, now });

  const cookieOptions = {
    path: SESSION_COOKIE_PATH,
    httpOnly: true,
    secure: production,
    sameSite: "lax",
  };

  app.addHook("onRequest", async (request, reply) => {
    reply.header("Cache-Control", "no-store");
  });

  function originOk(request) {
    return isAllowedOrigin(request.headers, { allowedOrigins });
  }

  function csrfOk(request, session) {
    return safeEqual(request.headers[CSRF_HEADER], session.csrfToken);
  }

  app.all("/api/admin/login.php", async (request, reply) => {
    if (request.method !== "POST") return fail(reply, 405, "METHOD_NOT_ALLOWED");
    if (!originOk(request)) return fail(reply, 403, "ORIGEM_INVALIDA");

    const body = request.body && typeof request.body === "object" ? request.body : {};
    const username = typeof body.username === "string" ? body.username.trim() : "";
    const password = typeof body.password === "string" ? body.password : "";
    if (!username || !password) return fail(reply, 400, "CREDENCIAIS_OBRIGATORIAS");

    const ipKey = request.ip || "unknown";
    const userKey = username.toLowerCase();
    if (ipThrottle.isBlocked(ipKey) || userThrottle.isBlocked(userKey)) {
      return fail(reply, 429, "MUITAS_TENTATIVAS");
    }

    try {
      const tooLong = username.length > 80 || Buffer.byteLength(password) > 1024;
      const user = tooLong ? null : await repository.findUserByUsername(username);
      const valid =
        user && Number(user.is_active) === 1
          ? await verifyPassword(password, user.password_hash)
          : await burnPasswordCheck(password);

      if (!valid) {
        ipThrottle.fail(ipKey);
        userThrottle.fail(userKey);
        await wait(loginFailureDelayMs);
        // Same answer for unknown user, wrong password and inactive user.
        return fail(reply, 401, "LOGIN_INVALIDO");
      }

      userThrottle.clear(userKey);
      // A new id on every login (no session fixation).
      await sessions.destroy(request.cookies[SESSION_COOKIE]);
      const { token, csrfToken } = await sessions.create(Number(user.id));
      reply.setCookie(SESSION_COOKIE, token, { ...cookieOptions, maxAge: Math.floor(sessions.absoluteMs / 1000) });

      return reply.send({
        ok: true,
        authenticated: true,
        user: { id: Number(user.id), username: user.username, displayName: user.display_name },
        csrfToken,
      });
    } catch (error) {
      logError(request, error, "Falha no login do admin");
      return fail(reply, 500, "ADMIN_LOGIN_ERRO");
    }
  });

  app.all("/api/admin/logout.php", async (request, reply) => {
    if (request.method !== "POST") return fail(reply, 405, "METHOD_NOT_ALLOWED");
    if (!originOk(request)) return fail(reply, 403, "ORIGEM_INVALIDA");

    try {
      const token = request.cookies[SESSION_COOKIE];
      const session = await sessions.read(token);
      if (session && !csrfOk(request, session)) return fail(reply, 403, "CSRF_INVALIDO");
      await sessions.destroy(token);
    } catch (error) {
      logError(request, error, "Falha no logout do admin");
    }
    reply.clearCookie(SESSION_COOKIE, cookieOptions);
    return reply.send({ ok: true, authenticated: false });
  });

  app.all("/api/admin/session.php", async (request, reply) => {
    if (request.method !== "GET") return fail(reply, 405, "METHOD_NOT_ALLOWED");
    try {
      const token = request.cookies[SESSION_COOKIE];
      const session = await sessions.read(token);
      if (!session) {
        if (token) reply.clearCookie(SESSION_COOKIE, cookieOptions);
        return reply.send({ ok: true, authenticated: false, user: null });
      }
      return reply.send({ ok: true, authenticated: true, user: session.user, csrfToken: session.csrfToken });
    } catch (error) {
      logError(request, error, "Falha ao ler a sessão do admin");
      return fail(reply, 500, "ADMIN_SESSAO_ERRO");
    }
  });

  // Every admin blog route: session first, then, for changes, the origin
  // and the CSRF token. Returns the session, or null once it has answered.
  async function guard(request, reply) {
    const session = await sessions.read(request.cookies[SESSION_COOKIE]);
    if (!session) {
      fail(reply, 401, "ADMIN_NAO_AUTENTICADO");
      return null;
    }
    if (MUTATING.has(request.method)) {
      if (!originOk(request)) {
        fail(reply, 403, "ORIGEM_INVALIDA");
        return null;
      }
      if (!csrfOk(request, session)) {
        fail(reply, 403, "CSRF_INVALIDO");
        return null;
      }
    }
    return session;
  }

  function failPost(request, reply, error) {
    if (error instanceof PostError) return fail(reply, error.status, error.code, error.field);
    if (error?.code === "ER_DUP_ENTRY") return fail(reply, 409, "SLUG_EM_USO", "slug");
    logError(request, error, "Falha no admin do blog");
    return fail(reply, 500, "BLOG_ADMIN_ERRO");
  }

  async function savePost(request, reply, id) {
    const { slugBase, ...columns } = normalizePostInput(request.body, { now: dbNow() });
    const isTaken = (slug, exceptId) => repository.slugTaken(slug, exceptId);
    if (columns.slug) {
      // A typed slug is kept as is, so a clash is reported instead of renamed.
      if (await isTaken(columns.slug, id ?? 0)) throw new PostError("SLUG_EM_USO", 409, "slug");
    } else {
      columns.slug = await uniqueSlug(slugBase, isTaken, id ?? 0);
    }
    if (id) {
      await repository.updatePost(id, columns);
      return reply.send({ ok: true, id, post: await repository.findPostById(id) });
    }
    const newId = Number(await repository.insertPost(columns));
    return reply.code(201).send({ ok: true, id: newId, post: await repository.findPostById(newId) });
  }

  /**
   * GET: list (?status=draft|published|archived, ?q=title or slug) or one
   * post (?id=). POST creates, PUT/PATCH update, DELETE removes (?id=).
   */
  app.all("/api/admin/blog/posts.php", { bodyLimit: POST_BODY_LIMIT }, async (request, reply) => {
    try {
      const { method } = request;
      if (method !== "GET" && !MUTATING.has(method)) return fail(reply, 405, "METHOD_NOT_ALLOWED");
      if (!(await guard(request, reply))) return reply;

      if (method === "GET") {
        if (request.query?.id !== undefined) {
          const id = parseId(request.query.id);
          if (!id) return fail(reply, 400, "ID_INVALIDO");
          const post = await repository.findPostById(id);
          if (!post) return fail(reply, 404, "POST_NAO_ENCONTRADO");
          return reply.send({ ok: true, post });
        }
        return reply.send({ ok: true, posts: await repository.listAllPosts(parseListFilters(request.query)) });
      }

      if (method === "POST") return await savePost(request, reply, null);

      if (method === "PUT" || method === "PATCH") {
        const id = parseId(request.body?.id);
        if (!id) return fail(reply, 400, "ID_INVALIDO");
        if (!(await repository.findPostById(id))) return fail(reply, 404, "POST_NAO_ENCONTRADO");
        return await savePost(request, reply, id);
      }

      const id = parseId(request.query?.id ?? request.body?.id);
      if (!id) return fail(reply, 400, "ID_INVALIDO");
      return reply.send({ ok: true, deleted: await repository.deletePost(id) });
    } catch (error) {
      return failPost(request, reply, error);
    }
  });

  /**
   * POST { id, action: "publish" | "archive" | "draft" }. Publishing sets
   * the date to now when it is empty. Only POST: a link can never change a
   * post.
   */
  app.all("/api/admin/blog/status.php", async (request, reply) => {
    try {
      if (request.method !== "POST") return fail(reply, 405, "METHOD_NOT_ALLOWED");
      if (!(await guard(request, reply))) return reply;

      const id = parseId(request.body?.id);
      if (!id) return fail(reply, 400, "ID_INVALIDO");
      const post = await repository.findPostById(id);
      if (!post) return fail(reply, 404, "POST_NAO_ENCONTRADO");

      const change = statusChange(post, request.body?.action, { now: dbNow() });
      await repository.setPostStatus(id, change);
      return reply.send({ ok: true, post: await repository.findPostById(id) });
    } catch (error) {
      return failPost(request, reply, error);
    }
  });
}
