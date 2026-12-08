import fs from "node:fs";
import path from "node:path";
import Fastify, { LogController } from "fastify";
import fastifyCompress from "@fastify/compress";
import fastifyStatic from "@fastify/static";
import { ContactError, handleContact } from "./contact.js";
import { unavailableRepository } from "./db.js";
import { nowAt } from "./posts.js";
import { createRateLimiter } from "./rateLimit.js";
import adminRoutes from "./routes/admin.js";
import blogRoutes from "./routes/blog.js";
import { isAllowedOrigin, securityHeaders } from "./security.js";
import { createTurnstileVerifier } from "./turnstile.js";

const ONE_YEAR = "public, max-age=31536000, immutable";
const ONE_DAY = "public, max-age=86400";
const NO_CACHE = "no-cache";

function cacheControlFor(filePath) {
  const normalized = filePath.split(path.sep).join("/");
  if (normalized.includes("/assets/")) return ONE_YEAR;
  if (normalized.endsWith(".html")) return NO_CACHE;
  return ONE_DAY;
}

/** Strips anything that could carry personal data before logging an error. */
function safeError(error) {
  const cause = error?.cause ?? error;
  return {
    name: cause?.name,
    code: cause?.code,
    responseCode: cause?.responseCode,
    command: cause?.command,
    message: typeof cause?.message === "string" ? cause.message.slice(0, 300) : undefined,
  };
}

/**
 * Builds the HTTP server. Everything external (SMTP, Turnstile, clock) is
 * injected so the tests can run it without network.
 */
export async function buildApp({
  distDir,
  // Optional folder served at /datasets (a Dokploy volume in production).
  datasetsDir,
  mailer,
  verifyCaptcha,
  turnstileSecret = "",
  mail,
  production = false,
  allowedOrigins = [],
  // Valid submissions (each one costs a captcha check and an e-mail).
  rateLimit = { limit: 5, windowMs: 15 * 60 * 1000 },
  // Every request to /api/contact, valid or not, so malformed requests
  // cannot hammer the server either.
  requestRateLimit = { limit: 30, windowMs: 15 * 60 * 1000 },
  trustProxy = "loopback,linklocal,uniquelocal",
  logger = true,
  // Blog and admin (server/db.js). Without a repository they answer with
  // their error codes, as the PHP version did without db-config.
  repository = unavailableRepository(),
  dbTimezone = "-03:00",
  now = Date.now,
  // Overrides for tests: loginLimit, loginFailureDelayMs, session.
  admin = {},
}) {
  const app = Fastify({
    // Request logging is off: it would record IPs and URLs of every visitor.
    logger,
    logController: new LogController({ disableRequestLogging: true }),
    trustProxy,
    bodyLimit: 32 * 1024,
  });

  const headers = securityHeaders({ production });
  app.addHook("onSend", async (request, reply, payload) => {
    reply.headers(headers);
    return payload;
  });

  await app.register(fastifyCompress, { global: true });

  const captcha =
    verifyCaptcha ?? createTurnstileVerifier({ secret: turnstileSecret, production, logger: app.log });

  const rateLimiter = createRateLimiter(rateLimit);
  const requestLimiter = createRateLimiter(requestRateLimit);

  app.get("/healthz", async () => ({ ok: true }));

  // onRequest runs before the body is parsed, so malformed requests count too.
  const limitRequests = async (request, reply) => {
    if (!requestLimiter.hit(request.ip)) {
      reply.header("Cache-Control", "no-store");
      return reply.code(429).send({ ok: false, error: "MUITAS_TENTATIVAS" });
    }
  };

  app.post("/api/contact", { onRequest: limitRequests }, async (request, reply) => {
    reply.header("Cache-Control", "no-store");

    if (!isAllowedOrigin(request.headers, { allowedOrigins })) {
      return reply.code(403).send({ ok: false, error: "ORIGEM_INVALIDA" });
    }

    try {
      await handleContact(request.body, { ip: request.ip, mailer, verifyCaptcha: captcha, rateLimiter, mail });
      return reply.send({ ok: true });
    } catch (error) {
      if (error instanceof ContactError) {
        if (error.code === "ERRO_ENVIO") {
          request.log.error({ err: safeError(error) }, "Falha ao enviar o e-mail de contato");
        }
        return reply.code(error.status).send({ ok: false, error: error.code });
      }
      request.log.error({ err: safeError(error) }, "Erro inesperado no contato");
      return reply.code(500).send({ ok: false, error: "ERRO_ENVIO" });
    }
  });

  app.all("/api/*", async (request, reply) => reply.code(404).send({ ok: false, error: "NAO_ENCONTRADO" }));

  app.setErrorHandler((error, request, reply) => {
    const status = error.statusCode && error.statusCode < 500 ? error.statusCode : 500;
    if (status >= 500) request.log.error({ err: safeError(error) }, "Erro no servidor");
    if (request.url.startsWith("/api/")) {
      const code = status === 413 ? "MENSAGEM_LONGA" : status === 415 || status === 400 ? "CAMPOS_OBRIGATORIOS" : "ERRO_ENVIO";
      return reply.code(status).send({ ok: false, error: code });
    }
    return reply.code(status).send(status >= 500 ? "Erro interno" : error.message);
  });

  const indexPath = distDir ? path.join(distDir, "index.html") : null;
  const hasDist = Boolean(indexPath && fs.existsSync(indexPath));

  const logError = (request, error, message) => request.log.error({ err: safeError(error) }, message);
  const dbNow = () => nowAt(dbTimezone, new Date(now()));
  await app.register(blogRoutes, {
    repository,
    dbNow,
    timezone: dbTimezone,
    indexPath: hasDist ? indexPath : null,
    logError,
  });
  await app.register(adminRoutes, { repository, production, allowedOrigins, dbNow, now, logError, ...admin });

  if (datasetsDir) {
    if (fs.existsSync(datasetsDir)) {
      await app.register(fastifyStatic, {
        root: datasetsDir,
        prefix: "/datasets/",
        decorateReply: false,
        dotfiles: "deny",
        index: false,
        cacheControl: false,
        setHeaders(reply) {
          reply.header("Cache-Control", ONE_DAY);
        },
      });
    } else {
      app.log.warn({ datasetsDir }, "DATASETS_DIR não existe: /datasets vai responder 404.");
    }
  }

  if (!hasDist) {
    app.log.warn("dist/index.html não encontrado: servindo apenas a API (rode npm run build).");
    return app;
  }

  await app.register(fastifyStatic, {
    root: distDir,
    dotfiles: "deny",
    index: false,
    cacheControl: false,
    // Route HTML copies are reached through their clean URL only.
    allowedPath: (pathName) => !pathName.startsWith("/_routes/"),
    setHeaders(reply, filePath) {
      reply.header("Cache-Control", cacheControlFor(filePath));
    },
  });

  app.get("/", async (request, reply) => reply.sendFile("index.html"));

  const routesDir = path.join(distDir, "_routes");

  // SPA fallback. Known routes get the HTML whose <head> carries their own
  // meta tags (written by scripts/generate-seo.mjs); others get index.html.
  app.setNotFoundHandler(async (request, reply) => {
    const pathname = decodeURIComponent(request.url.split("?")[0]);
    const wantsPage = (request.method === "GET" || request.method === "HEAD") && !path.extname(pathname);
    if (!wantsPage) {
      return reply.code(404).type("text/plain").send("Não encontrado");
    }

    reply.header("Cache-Control", NO_CACHE);
    const clean = pathname.replace(/\/+$/, "");
    if (clean && !clean.includes("..")) {
      const routeFile = path.join(routesDir, `${clean.slice(1)}.html`);
      if (routeFile.startsWith(routesDir + path.sep) && fs.existsSync(routeFile)) {
        return reply.sendFile(path.relative(distDir, routeFile));
      }
    }
    return reply.sendFile("index.html");
  });

  return app;
}
