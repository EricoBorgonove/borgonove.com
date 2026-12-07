import { isIP } from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";
import nodemailer from "nodemailer";
import { buildApp } from "./app.js";
import { readConfig } from "./config.js";

const config = readConfig();
const distDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "dist");

const transport = nodemailer.createTransport({
  host: config.smtp.host,
  port: config.smtp.port,
  secure: config.smtp.secure,
  // With port 587, refuse to send unless the server upgrades to TLS.
  requireTLS: !config.smtp.secure,
  auth: config.smtp.user ? { user: config.smtp.user, pass: config.smtp.pass } : undefined,
  // Certificate verification stays on (Node default): the Mailu certificate
  // must be valid for SMTP_HOST.
  tls: { minVersion: "TLSv1.2", ...(isIP(config.smtp.host) ? {} : { servername: config.smtp.host }) },
  connectionTimeout: 10_000,
  greetingTimeout: 10_000,
  socketTimeout: 20_000,
});

const app = await buildApp({
  distDir,
  datasetsDir: config.datasetsDir || undefined,
  production: config.production,
  allowedOrigins: config.allowedOrigins,
  trustProxy: config.trustProxy,
  mail: config.mail,
  mailer: transport,
  turnstileSecret: config.turnstileSecret,
  logger: { level: config.production ? "info" : "debug" },
});

if (!config.smtp.user || !config.smtp.pass) {
  app.log.warn("SMTP_USER/SMTP_PASS ausentes: o envio de e-mail vai falhar.");
}

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => {
    app.close().then(() => process.exit(0));
  });
}

await app.listen({ port: config.port, host: config.host });
