const VERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

/**
 * Returns verifyCaptcha(token, ip) -> { ok, unavailable? }.
 * Without a secret, verification is skipped only outside production.
 */
export function createTurnstileVerifier({ secret, production, fetchImpl = globalThis.fetch, timeoutMs = 8000, logger }) {
  if (!secret) {
    if (production) {
      logger?.error("TURNSTILE_SECRET ausente em produção: o formulário de contato recusará envios.");
      return async () => ({ ok: false, unavailable: true });
    }
    logger?.warn("TURNSTILE_SECRET ausente: verificação do Turnstile desativada (apenas desenvolvimento).");
    return async () => ({ ok: true, skipped: true });
  }

  return async function verifyCaptcha(token, ip) {
    if (!token || token.length > 2048) return { ok: false };
    const body = new URLSearchParams({ secret, response: token });
    if (ip) body.set("remoteip", ip);

    try {
      const response = await fetchImpl(VERIFY_URL, {
        method: "POST",
        body,
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (!response.ok) {
        logger?.error({ status: response.status }, "Turnstile siteverify respondeu com erro");
        return { ok: false, unavailable: true };
      }
      const result = await response.json();
      return { ok: result.success === true };
    } catch (error) {
      logger?.error({ err: { name: error.name, message: error.message } }, "Falha ao consultar o Turnstile");
      return { ok: false, unavailable: true };
    }
  };
}
