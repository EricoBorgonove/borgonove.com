const TURNSTILE = "https://challenges.cloudflare.com";

// External services the pages already use: ViaCEP (busca de CEP), Graph API
// (sorteio do Instagram) and QR Server (gerador de QR Code).
const CONNECT_SOURCES = [
  "'self'",
  TURNSTILE,
  "https://viacep.com.br",
  "https://graph.facebook.com",
  "https://api.qrserver.com",
];

export const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  `script-src 'self' ${TURNSTILE}`,
  `frame-src ${TURNSTILE}`,
  `connect-src ${CONNECT_SOURCES.join(" ")}`,
  // Blog covers and the QR code come from arbitrary https URLs.
  "img-src 'self' data: blob: https:",
  "style-src 'self' 'unsafe-inline'",
  "font-src 'self' data:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'self'",
].join("; ");

export function securityHeaders({ production }) {
  const headers = {
    "Content-Security-Policy": CONTENT_SECURITY_POLICY,
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "X-Frame-Options": "SAMEORIGIN",
    "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=()",
  };
  if (production) headers["Strict-Transport-Security"] = "max-age=31536000";
  return headers;
}

function hostOf(value) {
  try {
    return new URL(value).host.toLowerCase();
  } catch {
    return null;
  }
}

/**
 * Accepts the request when its Origin (or, without it, its Referer) is the
 * site itself or one of the configured origins.
 */
export function isAllowedOrigin(headers, { allowedOrigins = [] } = {}) {
  const source = headers.origin || headers.referer;
  const sourceHost = source ? hostOf(source) : null;
  if (!sourceHost) return false;

  const requestHost = String(headers["x-forwarded-host"] || headers.host || "")
    .split(",")[0]
    .trim()
    .toLowerCase();
  if (sourceHost === requestHost) return true;

  return allowedOrigins.some((origin) => hostOf(origin) === sourceHost);
}
