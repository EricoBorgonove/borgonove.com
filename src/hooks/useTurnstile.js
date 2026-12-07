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
 * Cloudflare Turnstile widget, always visible: the challenge starts as soon
 * as it renders and its token is kept until the form is sent. The widget
 * follows the site's theme ("light"/"dark") and language, and is rendered
 * again when either changes. Without a site key (development, tests) it is
 * disabled and getToken() returns "".
 */
export function useTurnstile({ siteKey, language, theme }) {
  const containerRef = useRef(null);
  const widgetRef = useRef(null);
  const tokenRef = useRef("");
  const pendingRef = useRef(null);

  useEffect(() => {
    if (!siteKey) return undefined;
    let cancelled = false;

    loadTurnstile()
      .then((turnstile) => {
        if (cancelled || !containerRef.current) return;
        tokenRef.current = "";
        widgetRef.current = turnstile.render(containerRef.current, {
          sitekey: siteKey,
          appearance: "always",
          theme: theme === "light" ? "light" : "dark",
          language: language === "en" ? "en" : "pt-br",
          callback: (token) => {
            tokenRef.current = token;
            pendingRef.current?.resolve(token);
          },
          "expired-callback": () => {
            // Turnstile refreshes the challenge by itself (refresh-expired: auto).
            tokenRef.current = "";
          },
          "error-callback": () => {
            tokenRef.current = "";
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
      tokenRef.current = "";
    };
  }, [siteKey, language, theme]);

  /**
   * The token for one submission. If the visitor has not finished the
   * challenge yet, waits for it. Tokens are single use, so the widget is
   * reset right away to prepare the next one.
   */
  const getToken = useCallback(async () => {
    if (!siteKey) return "";
    const turnstile = await loadTurnstile();
    if (widgetRef.current === null) throw new Error("CAPTCHA_INVALIDO");

    const token =
      tokenRef.current ||
      (await new Promise((resolve, reject) => {
        const finish = (callback) => (value) => {
          clearTimeout(timer);
          pendingRef.current = null;
          callback(value);
        };
        const timer = setTimeout(finish(() => reject(new Error("CAPTCHA_INVALIDO"))), TOKEN_TIMEOUT_MS);
        pendingRef.current = { resolve: finish(resolve), reject: finish(reject) };
      }));

    tokenRef.current = "";
    turnstile.reset(widgetRef.current);
    return token;
  }, [siteKey]);

  return { containerRef, getToken, enabled: Boolean(siteKey) };
}
