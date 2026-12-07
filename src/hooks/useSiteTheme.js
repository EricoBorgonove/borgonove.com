import { useSyncExternalStore } from "react";

function subscribe(onChange) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.body, { attributes: true, attributeFilter: ["class"] });
  return () => observer.disconnect();
}

function getTheme() {
  return document.body.classList.contains("light-theme") ? "light" : "dark";
}

/**
 * "light" or "dark", following the site's theme toggle (the Navbar sets the
 * "light-theme" class on <body>). Updates when the visitor switches it.
 */
export function useSiteTheme() {
  return useSyncExternalStore(subscribe, getTheme, () => "dark");
}
