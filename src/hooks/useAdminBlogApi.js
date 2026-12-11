import { useCallback, useMemo } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useAdminAuth } from "./useAdminAuth";

const BASE = `${import.meta.env.BASE_URL}api/admin/blog`;

async function parseJsonSafe(response) {
  const raw = await response.text();
  if (!raw) return {};
  try {
    return JSON.parse(raw);
  } catch {
    return {};
  }
}

/**
 * Calls to the admin blog API. Changes carry the session's CSRF token; a 401
 * (expired session) goes back to the login. Each call resolves to
 * { ok, status, data } and never throws: network failures come back as
 * { ok: false, data: { error: "NETWORK_ERROR" } }.
 */
export function useAdminBlogApi() {
  const { csrfToken } = useAdminAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const call = useCallback(
    async (path, { method = "GET", body } = {}) => {
      const headers = { Accept: "application/json" };
      if (method !== "GET") headers["X-CSRF-Token"] = csrfToken;
      if (body !== undefined) headers["Content-Type"] = "application/json";
      try {
        const response = await fetch(`${BASE}/${path}`, {
          method,
          credentials: "same-origin",
          headers,
          body: body === undefined ? undefined : JSON.stringify(body),
        });
        const data = await parseJsonSafe(response);
        if (response.status === 401) {
          navigate("/admin/login", { replace: true, state: { from: location } });
        }
        return { ok: response.ok && data?.ok === true, status: response.status, data };
      } catch {
        return { ok: false, status: 0, data: { ok: false, error: "NETWORK_ERROR" } };
      }
    },
    [csrfToken, navigate, location],
  );

  return useMemo(
    () => ({
      listPosts({ status = "all", q = "" } = {}) {
        const params = new URLSearchParams();
        if (status && status !== "all") params.set("status", status);
        if (q.trim()) params.set("q", q.trim());
        const query = params.toString();
        return call(`posts.php${query ? `?${query}` : ""}`);
      },
      getPost(id) {
        return call(`posts.php?id=${encodeURIComponent(id)}`);
      },
      savePost(post) {
        return call("posts.php", { method: post.id ? "PUT" : "POST", body: post });
      },
      setStatus(id, action) {
        return call("status.php", { method: "POST", body: { id, action } });
      },
      deletePost(id) {
        return call(`posts.php?id=${encodeURIComponent(id)}`, { method: "DELETE" });
      },
    }),
    [call],
  );
}
