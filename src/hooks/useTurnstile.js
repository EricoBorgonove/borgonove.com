import { useCallback, useEffect, useRef } from "react";

const SCRIPT_SRC = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
// Long enough for a visitor to solve an interactive challenge.
const TOKEN_TIMEOUT_MS = 60_000;

let scriptPromise;

// The script is added on demand, so only pages that render the contact form
// talk to Cloudflare.
function loadTurnstile() {
  if (typeof window === "undefined") return Promise.reject(new Error("TURNSTILE_INDISPONIVEL"));
  if (window.turnstile) return Promise.resolve(window.turnstile);
  if (!scriptPromise) {
    scriptPromise = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = SCRIPT_SRC;
      script.async = true;
      script.defer = true;
      script.onload = () => (window.turnstile ? resolve(window.turnstile) : reject(new Error("TURNSTILE_INDISPONIVEL")));
      script.onerror = () => {
        scriptPromise = undefined;
        script.remove();
        reject(new Error("TURNSTILE_INDISPONIVEL"));
      };
      document.head.appendChild(script);
    });
  }
  return scriptPromise;
}

/**
 * Cloudflare Turnstile in "execute" mode: the challenge runs when the form is
 * submitted, and only becomes visible if Cloudflare needs the visitor to act.
 * Without a site key (development, tests) it is disabled and returns "".
 */
export function useTurnstile({ siteKey, language }) {
  const containerRef = useRef(null);
  const widgetRef = useRef(null);
  const pendingRef = useRef(null);

  useEffect(() => {
    if (!siteKey) return undefined;
    let cancelled = false;

    loadTurnstile()
      .then((turnstile) => {
        if (cancelled || !containerRef.current) return;
        widgetRef.current = turnstile.render(containerRef.current, {
          sitekey: siteKey,
          execution: "execute",
          appearance: "interaction-only",
          language: language === "en" ? "en" : "pt-br",
          callback: (token) => {
            pendingRef.current?.resolve(token);
          },
          "error-callback": () => {
            pendingRef.current?.reject(new Error("CAPTCHA_INVALIDO"));
            return true;
          },
        });
      })
      .catch(() => {});

    return () => {
      cancelled = true;
      if (widgetRef.current !== null && window.turnstile) window.turnstile.remove(widgetRef.current);
      widgetRef.current = null;
    };
  }, [siteKey, language]);

  const getToken = useCallback(async () => {
    if (!siteKey) return "";
    const turnstile = await loadTurnstile();
    if (widgetRef.current === null) throw new Error("CAPTCHA_INVALIDO");

    return new Promise((resolve, reject) => {
      const finish = (callback) => (value) => {
        clearTimeout(timer);
        pendingRef.current = null;
        callback(value);
      };
      const timer = setTimeout(finish(() => reject(new Error("CAPTCHA_INVALIDO"))), TOKEN_TIMEOUT_MS);
      pendingRef.current = { resolve: finish(resolve), reject: finish(reject) };
      // Tokens are single use: start a fresh challenge on every submission.
      turnstile.reset(widgetRef.current);
      turnstile.execute(widgetRef.current);
    });
  }, [siteKey]);

  return { containerRef, getToken, enabled: Boolean(siteKey) };
}
