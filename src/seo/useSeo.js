import { useEffect, useMemo } from "react";
import { useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";
import enCommon from "../locales/en/common.json";
import ptCommon from "../locales/pt/common.json";
import { DEFAULT_IMAGE, SITE_NAME, absoluteUrl, createRouteMeta, formatTitle, resolveRouteMeta } from "./routeMeta";

const pages = createRouteMeta(ptCommon, enCommon);

// A page with its own data (a lesson, a blog post) registers it here; it wins
// over the route table while the user stays on that pathname.
let pageOverride = null;
let currentRoute = null;

function setMeta(attribute, key, content) {
  let element = document.head.querySelector(`meta[${attribute}="${key}"]`);
  if (content === null || content === undefined || content === "") {
    element?.remove();
    return;
  }
  if (!element) {
    element = document.createElement("meta");
    element.setAttribute(attribute, key);
    document.head.appendChild(element);
  }
  element.setAttribute("content", content);
}

function setCanonical(href) {
  let element = document.head.querySelector('link[rel="canonical"]');
  if (!href) {
    element?.remove();
    return;
  }
  if (!element) {
    element = document.createElement("link");
    element.setAttribute("rel", "canonical");
    document.head.appendChild(element);
  }
  element.setAttribute("href", href);
}

function applyHead() {
  if (!currentRoute || typeof document === "undefined") return;
  const override = pageOverride?.pathname === currentRoute.pathname ? pageOverride.meta : null;
  const meta = { ...currentRoute.meta, ...(override ?? {}) };
  if (override?.title) meta.fullTitle = false;

  const title = formatTitle(meta);
  const url = meta.canonicalPath ? absoluteUrl(meta.canonicalPath) : null;
  const rawImage = meta.image || DEFAULT_IMAGE;
  const image = /^https?:\/\//.test(rawImage) ? rawImage : absoluteUrl(rawImage);

  document.title = title;
  setMeta("name", "description", meta.description);
  setMeta("name", "robots", meta.noindex ? "noindex, nofollow" : null);
  setCanonical(meta.noindex ? null : url);
  setMeta("property", "og:title", title);
  setMeta("property", "og:description", meta.description);
  setMeta("property", "og:url", url);
  setMeta("property", "og:type", meta.type || "website");
  setMeta("property", "og:image", image);
  setMeta("property", "og:image:width", meta.image ? null : "1200");
  setMeta("property", "og:image:height", meta.image ? null : "630");
  setMeta("property", "og:site_name", SITE_NAME);
  setMeta("property", "og:locale", currentRoute.language === "en" ? "en_US" : "pt_BR");
  setMeta("name", "twitter:card", "summary_large_image");
  setMeta("name", "twitter:title", title);
  setMeta("name", "twitter:description", meta.description);
  setMeta("name", "twitter:image", image);
}

/** Applies the current route's metadata to <head>. Call once inside the router. */
export function useRouteSeo() {
  const { pathname } = useLocation();
  const { i18n } = useTranslation();
  const language = (i18n.resolvedLanguage || i18n.language || "pt").startsWith("en") ? "en" : "pt";
  const meta = useMemo(() => resolveRouteMeta(pages, pathname, language), [pathname, language]);

  useEffect(() => {
    currentRoute = { pathname, language, meta };
    applyHead();
  }, [pathname, language, meta]);
}

/**
 * Lets a page refine the route metadata with its own data.
 * Pass null while the data is not available.
 */
export function usePageMeta(meta) {
  const { pathname } = useLocation();
  const title = meta?.title;
  const description = meta?.description;
  const image = meta?.image;
  const type = meta?.type;
  const noindex = meta?.noindex;

  useEffect(() => {
    if (!title && !description) return undefined;
    const override = {
      pathname,
      meta: Object.fromEntries(
        Object.entries({ title, description, image, type, noindex }).filter(([, value]) => value !== undefined && value !== null && value !== ""),
      ),
    };
    pageOverride = override;
    applyHead();
    return () => {
      if (pageOverride === override) {
        pageOverride = null;
        applyHead();
      }
    };
  }, [pathname, title, description, image, type, noindex]);
}
