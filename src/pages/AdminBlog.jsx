import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import "../components/blog/adminBlog.css";
import Dialog from "../components/ui/Dialog";
import { Button, Input, Notice, PageDescription, PageHeader, PageTemplate, PageTitle, Panel, Select } from "../components/ui/Patterns";
import { useAdminBlogApi } from "../hooks/useAdminBlogApi";
import { formatPostDate } from "../utils/blogPost";
import { adminBlogText, statusLabel } from "./adminBlogText";

const SHORT_DATE = { dateStyle: "short", timeStyle: "short" };
const SEARCH_DELAY_MS = 300;

function StatusBadge({ status, txt }) {
  return <span className={`admin-blog-badge admin-blog-badge--${status}`}>{statusLabel(txt, status)}</span>;
}

function postTitle(post) {
  return post.title_pt || post.title_en || post.slug;
}

/** The buttons of one post, used by both the table row and the card. */
function PostActions({ post, txt, busy, onStatus, onDelete }) {
  return (
    <div className="admin-blog-actions" role="group" aria-label={txt.actionsFor(postTitle(post))}>
      <Link className="admin-blog-action" to={`/admin/blog/${post.id}/editar`}>
        {txt.edit}
      </Link>
      {post.status !== "published" && (
        <button type="button" className="admin-blog-action" disabled={busy} onClick={() => onStatus(post, "publish")}>
          {txt.publish}
        </button>
      )}
      {post.status === "published" && (
        <button type="button" className="admin-blog-action" disabled={busy} onClick={() => onStatus(post, "archive")}>
          {txt.archive}
        </button>
      )}
      {post.status !== "draft" && (
        <button type="button" className="admin-blog-action" disabled={busy} onClick={() => onStatus(post, "draft")}>
          {txt.toDraft}
        </button>
      )}
      {post.status === "published" && (
        <a className="admin-blog-action" href={`/blog/${post.slug}`} target="_blank" rel="noopener noreferrer">
          {txt.view}
          <span className="sr-only"> {txt.newTab}</span>
        </a>
      )}
      <button type="button" className="admin-blog-action admin-blog-action--danger" disabled={busy} onClick={() => onDelete(post)}>
        {txt.delete}
      </button>
    </div>
  );
}

/**
 * /admin/blog: every post, newest first, with status filter, search and the
 * actions of each post. Changes update the list in place.
 */
export default function AdminBlog() {
  const { i18n } = useTranslation();
  const isEn = i18n.resolvedLanguage?.startsWith("en");
  const txt = adminBlogText(isEn);
  const api = useAdminBlogApi();

  const [status, setStatus] = useState("all");
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [reloads, setReloads] = useState(0);
  // What was loaded and for which filters; "loading" is derived from it.
  const [loaded, setLoaded] = useState({ key: null, posts: [], error: false });
  const [feedback, setFeedback] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const [toDelete, setToDelete] = useState(null);
  const feedbackRef = useRef(null);

  // The search goes to the server once the admin stops typing.
  useEffect(() => {
    const timer = setTimeout(() => setQuery(search.trim()), SEARCH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [search]);

  const key = `${status}|${query}|${reloads}`;
  useEffect(() => {
    let active = true;
    api.listPosts({ status, q: query }).then((result) => {
      // Only the latest request counts (filters can change quickly).
      if (!active || result.status === 401) return;
      setLoaded({ key, posts: result.ok && Array.isArray(result.data.posts) ? result.data.posts : [], error: !result.ok });
    });
    return () => {
      active = false;
    };
  }, [api, status, query, key]);

  const loading = loaded.key !== key;
  const loadError = !loading && loaded.error;
  const posts = loaded.posts;
  const setPosts = useCallback((update) => setLoaded((current) => ({ ...current, posts: update(current.posts) })), []);

  function announce(tone, message) {
    setFeedback({ tone, message });
    requestAnimationFrame(() => feedbackRef.current?.focus());
  }

  async function changeStatus(post, action) {
    setBusyId(post.id);
    const result = await api.setStatus(post.id, action);
    setBusyId(null);
    if (!result.ok) {
      announce("error", txt.errors[result.data?.error] ?? txt.actionError);
      return;
    }
    const updated = result.data.post;
    // Leaves the list when it no longer matches the status filter.
    setPosts((current) =>
      status !== "all" && updated.status !== status
        ? current.filter((item) => item.id !== updated.id)
        : current.map((item) => (item.id === updated.id ? updated : item)),
    );
    const message = { publish: txt.published, archive: txt.archived, draft: txt.drafted }[action];
    announce("info", message(postTitle(updated)));
  }

  async function confirmDelete() {
    const post = toDelete;
    setToDelete(null);
    setBusyId(post.id);
    const result = await api.deletePost(post.id);
    setBusyId(null);
    if (!result.ok) {
      announce("error", txt.errors[result.data?.error] ?? txt.actionError);
      return;
    }
    setPosts((current) => current.filter((item) => item.id !== post.id));
    announce("info", txt.deleted(postTitle(post)));
  }

  const filtered = status !== "all" || query !== "";
  const actionProps = { txt, onStatus: changeStatus, onDelete: setToDelete };
  const date = (value) => (value ? formatPostDate(value, isEn, SHORT_DATE) : txt.noDate);

  return (
    <PageTemplate width="wide">
      <nav aria-label={isEn ? "Breadcrumb" : "Navegação estrutural"} className="mb-6 text-sm text-slate-400 flex flex-wrap gap-2">
        <Link to="/admin" className="hover:text-cyan-200 transition">
          {txt.breadcrumbAdmin}
        </Link>
        <span aria-hidden="true">/</span>
        <span className="text-cyan-300" aria-current="page">
          {txt.breadcrumbBlog}
        </span>
      </nav>

      <div className="admin-blog-editor-header">
        <PageHeader className="mb-0">
          <PageTitle className="text-white">{txt.listTitle}</PageTitle>
          <PageDescription className="mt-3">{txt.listDescription}</PageDescription>
        </PageHeader>
        <Button to="/admin/blog/novo" variant="primary">
          {txt.newPost}
        </Button>
      </div>

      <div ref={feedbackRef} tabIndex={-1} className="mb-6 outline-none">
        {feedback && <Notice tone={feedback.tone}>{feedback.message}</Notice>}
      </div>

      <Panel as="section" layout="plain" aria-labelledby="admin-blog-list-heading">
        <h2 id="admin-blog-list-heading" className="sr-only">
          {txt.listTitle}
        </h2>
        <div className="admin-blog-toolbar mb-6">
          <div className="ui-field">
            <label htmlFor="admin-blog-status">{txt.filterLabel}</label>
            <Select id="admin-blog-status" value={status} onChange={(event) => setStatus(event.target.value)}>
              <option value="all">{txt.statusAll}</option>
              <option value="draft">{txt.statusDraft}</option>
              <option value="published">{txt.statusPublished}</option>
              <option value="archived">{txt.statusArchived}</option>
            </Select>
          </div>
          <div className="ui-field admin-blog-search">
            <label htmlFor="admin-blog-search">{txt.searchLabel}</label>
            <Input
              id="admin-blog-search"
              type="search"
              value={search}
              placeholder={txt.searchPlaceholder}
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>
          {!loading && !loadError && (
            <p className="admin-blog-count" aria-live="polite">
              {txt.count(posts.length)}
            </p>
          )}
        </div>

        {loading && <p className="text-sm text-slate-400">{txt.loading}</p>}

        {!loading && loadError && (
          <div className="grid gap-3 justify-items-start">
            <Notice tone="error">{txt.loadError}</Notice>
            <Button variant="secondary" onClick={() => setReloads((count) => count + 1)}>
              {txt.retry}
            </Button>
          </div>
        )}

        {!loading && !loadError && posts.length === 0 && (
          <div className="ui-empty">
            <h3>{filtered ? txt.noResultsTitle : txt.emptyTitle}</h3>
            <p className="ui-muted">{filtered ? txt.noResultsDescription : txt.emptyDescription}</p>
            {!filtered && (
              <Button to="/admin/blog/novo" variant="primary">
                {txt.newPost}
              </Button>
            )}
          </div>
        )}

        {!loading && !loadError && posts.length > 0 && (
          <>
            <div className="admin-blog-table-wrap ui-table-container">
              <table className="admin-blog-table">
                <thead>
                  <tr>
                    <th scope="col">{txt.colTitle}</th>
                    <th scope="col">{txt.colSlug}</th>
                    <th scope="col">{txt.colStatus}</th>
                    <th scope="col">{txt.colPublishedAt}</th>
                    <th scope="col">{txt.colUpdatedAt}</th>
                    <th scope="col">{txt.colActions}</th>
                  </tr>
                </thead>
                <tbody>
                  {posts.map((post) => (
                    <tr key={post.id} data-post-id={post.id}>
                      <td>
                        <div className="admin-blog-title">{post.title_pt || post.title_en}</div>
                        {post.title_en && post.title_pt && (
                          <div className="admin-blog-subtitle" lang="en">
                            {post.title_en}
                          </div>
                        )}
                      </td>
                      <td className="admin-blog-slug">{post.slug}</td>
                      <td>
                        <StatusBadge status={post.status} txt={txt} />
                      </td>
                      <td className="admin-blog-date">{date(post.published_at)}</td>
                      <td className="admin-blog-date">{date(post.updated_at)}</td>
                      <td>
                        <PostActions post={post} busy={busyId === post.id} {...actionProps} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <ul className="admin-blog-cards">
              {posts.map((post) => (
                <li key={post.id} className="admin-blog-card" data-post-id={post.id}>
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h3 className="admin-blog-title">{post.title_pt || post.title_en}</h3>
                      {post.title_en && post.title_pt && (
                        <p className="admin-blog-subtitle" lang="en">
                          {post.title_en}
                        </p>
                      )}
                    </div>
                    <StatusBadge status={post.status} txt={txt} />
                  </div>
                  <dl>
                    <dt>{txt.colSlug}</dt>
                    <dd className="admin-blog-slug">{post.slug}</dd>
                    <dt>{txt.colPublishedAt}</dt>
                    <dd>{date(post.published_at)}</dd>
                    <dt>{txt.colUpdatedAt}</dt>
                    <dd>{date(post.updated_at)}</dd>
                  </dl>
                  <PostActions post={post} busy={busyId === post.id} {...actionProps} />
                </li>
              ))}
            </ul>
          </>
        )}
      </Panel>

      <Dialog open={Boolean(toDelete)} onClose={() => setToDelete(null)} title={txt.deleteTitle} closeLabel={txt.close}>
        {toDelete && (
          <div className="grid gap-4">
            <p className="ui-dialog-text">
              {txt.deleteText(postTitle(toDelete))} <strong>{txt.deleteWarning}</strong>
            </p>
            <div className="flex flex-wrap justify-end gap-3">
              <Button variant="secondary" onClick={() => setToDelete(null)}>
                {txt.cancel}
              </Button>
              <Button variant="custom" className="ui-button admin-blog-button--danger" onClick={confirmDelete}>
                {txt.deleteConfirm}
              </Button>
            </div>
          </div>
        )}
      </Dialog>
    </PageTemplate>
  );
}
