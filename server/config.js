function bool(value, fallback) {
  if (value === undefined || value === "") return fallback;
  return ["1", "true", "yes", "on"].includes(String(value).toLowerCase());
}

function list(value) {
  return String(value ?? "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

// Proxies allowed to set X-Forwarded-For. Default: private networks, where
// Dokploy's Traefik reaches the container. Visitors on public IPs cannot fake
// their address. Accepts "true", "false" or a comma list of IPs/CIDRs/names.
export const DEFAULT_TRUSTED_PROXIES = "loopback,linklocal,uniquelocal";

function trustProxy(value) {
  if (value === undefined || value === "") return DEFAULT_TRUSTED_PROXIES;
  if (["true", "false"].includes(String(value).toLowerCase())) return bool(value, false);
  return value;
}

/** Reads the configuration from environment variables (see .env.example). */
export function readConfig(env = process.env) {
  const port = Number(env.SMTP_PORT || 465);
  return {
    production: env.NODE_ENV === "production",
    port: Number(env.PORT || 3000),
    host: env.HOST || "0.0.0.0",
    trustProxy: trustProxy(env.TRUST_PROXY),
    allowedOrigins: list(env.ALLOWED_ORIGINS),
    smtp: {
      host: env.SMTP_HOST || "mail.borgonove.com",
      port,
      // 465 = TLS from the start (SMTPS); 587 = STARTTLS, required below.
      secure: bool(env.SMTP_SECURE, port === 465),
      user: env.SMTP_USER || "",
      pass: env.SMTP_PASS || "",
    },
    mail: {
      from: env.MAIL_FROM || "contato@borgonove.com",
      to: env.MAIL_TO || "contato@borgonove.com",
    },
    turnstileSecret: env.TURNSTILE_SECRET || "",
    datasetsDir: env.DATASETS_DIR || "",
  };
}
