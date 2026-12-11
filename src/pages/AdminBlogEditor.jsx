import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { isValidSlug, POST_LIMITS, postProblem, slugify } from "../../shared/blog.js";
import BlogPostView from "../components/blog/BlogPostView";
import "../components/blog/adminBlog.css";
import { Button, Input, Notice, PageTemplate, PageTitle, Panel, Select, Textarea } from "../components/ui/Patterns";
import { useAdminBlogApi } from "../hooks/useAdminBlogApi";
import { adminBlogText, statusLabel } from "./adminBlogText";

const EMPTY_POST = {
  id: null,
  slug: "",
  title_pt: "",
  title_en: "",
  excerpt_pt: "",
  excerpt_en: "",
  content_pt: "",
  content_en: "",
  cover_image_url: "",
  status: "draft",
  published_at: "",
};

const LANGS = ["pt", "en"];

/** Post from the API -> form values (datetime-local wants "YYYY-MM-DDTHH:MM"). */
function toForm(post) {
  const form = { ...EMPTY_POST };
  for (const field of Object.keys(EMPTY_POST)) form[field] = post[field] ?? EMPTY_POST[field];
  form.published_at = post.published_at ? String(post.published_at).replace(" ", "T").slice(0, 16) : "";
  return form;
}

function fromLocalDatetime(value) {
  return value ? `${value.replace("T", " ")}:00` : null;
}

function nowLocal() {
  const now = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}:00`;
}

/** Same rules as the server (shared/blog.js), with every problem at once. */
function validate(form, status) {
  const errors = {};
  const titleProblem = postProblem(form, "draft");
  if (titleProblem) errors[titleProblem.field] = titleProblem.code;
  if (status === "published") {
    const contentProblem = postProblem({ ...form, title_pt: "-" }, "published");
    if (contentProblem) errors[contentProblem.field] = contentProblem.code;
  }
  for (const lang of LANGS) {
    if (form[`title_${lang}`].length > POST_LIMITS.title) errors[`title_${lang}`] = "TITULO_LONGO";
    if (form[`excerpt_${lang}`].length > POST_LIMITS.excerpt) errors[`excerpt_${lang}`] = "RESUMO_LONGO";
    if (form[`content_${lang}`].length > POST_LIMITS.content) errors[`content_${lang}`] = "CONTEUDO_LONGO";
  }
  if (form.slug && !isValidSlug(form.slug)) errors.slug = "SLUG_INVALIDO";
  return errors;
}

const FIELD_ORDER = ["title_pt", "excerpt_pt", "content_pt", "title_en", "excerpt_en", "content_en", "slug", "cover_image_url", "status", "published_at"];

function coverCanPreview(url) {
  return /^https?:\/\//i.test(url) || (url.startsWith("/") && !url.startsWith("//"));
}

/**
 * /admin/blog/novo and /admin/blog/:id/editar: the full-page post editor.
 */
export default function AdminBlogEditor() {
  const { id } = useParams();
  const { i18n } = useTranslation();
  const isEn = i18n.resolvedLanguage?.startsWith("en");
  const txt = adminBlogText(isEn);
  const api = useAdminBlogApi();
  const navigate = useNavigate();
  const location = useLocation();
  const isNew = !id;

  const [form, setForm] = useState(isNew ? EMPTY_POST : null);
  const [saved, setSaved] = useState(isNew ? EMPTY_POST : null);
  const [loadError, setLoadError] = useState("");
  // A new post follows the Portuguese title until the slug is edited.
  const [slugTouched, setSlugTouched] = useState(!isNew);
  const [tab, setTab] = useState("pt");
  const [errors, setErrors] = useState({});
  const [feedback, setFeedback] = useState(location.state?.notice ? { tone: "info", message: location.state.notice } : null);
  const [saving, setSaving] = useState(false);
  const [preview, setPreview] = useState(false);
  const [previewLang, setPreviewLang] = useState(isEn ? "en" : "pt");
  const [failedCover, setFailedCover] = useState("");
  const feedbackRef = useRef(null);

  useEffect(() => {
    if (isNew) return undefined;
    let active = true;
    api.getPost(id).then((result) => {
      if (!active || result.status === 401) return;
      if (!result.ok) {
        setLoadError(result.status === 404 || result.status === 400 ? txt.postNotFound : txt.errors[result.data?.error] ?? txt.errors.fallback);
        return;
      }
      const loaded = toForm(result.data.post);
      setForm(loaded);
      setSaved(loaded);
    });
    return () => {
      active = false;
    };
    // txt changes with the language only; the post does not need to reload.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [api, id, isNew]);

  const dirty = Boolean(form && saved) && JSON.stringify(form) !== JSON.stringify(saved);

  // Leaving with unsaved changes: closing or reloading the tab, and links
  // inside the site (menu, breadcrumb, "Back to the list").
  useEffect(() => {
    if (!dirty) return undefined;
    const onBeforeUnload = (event) => {
      event.preventDefault();
      event.returnValue = "";
    };
    const onClick = (event) => {
      const link = event.target.closest?.("a[href]");
      if (!link || link.target === "_blank" || event.defaultPrevented || event.button !== 0) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      if (new URL(link.href, window.location.href).origin !== window.location.origin) return;
      if (!window.confirm(txt.unsaved)) {
        event.preventDefault();
        event.stopPropagation();
      }
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    document.addEventListener("click", onClick, true);
    return () => {
      window.removeEventListener("beforeunload", onBeforeUnload);
      document.removeEventListener("click", onClick, true);
    };
  }, [dirty, txt.unsaved]);

  function update(field, value) {
    setForm((current) => {
      const next = { ...current, [field]: value };
      if (field === "title_pt" && !slugTouched) next.slug = slugify(value, { fallback: "" });
      return next;
    });
    if (errors[field]) {
      setErrors((current) => {
        const rest = { ...current };
        delete rest[field];
        return rest;
      });
    }
  }

  function announce(tone, message) {
    setFeedback({ tone, message });
    requestAnimationFrame(() => feedbackRef.current?.focus());
  }

  function showErrors(found) {
    setErrors(found);
    const first = FIELD_ORDER.find((field) => found[field]);
    if (!first) return;
    if (first.endsWith("_en")) setTab("en");
    else if (first.endsWith("_pt")) setTab("pt");
    setPreview(false);
    // Waits for the tab to show before moving the focus.
    requestAnimationFrame(() => document.getElementById(`post-${first}`)?.focus());
  }

  async function save(status) {
    const found = validate(form, status);
    if (Object.keys(found).length > 0) {
      setFeedback({ tone: "error", message: txt.fixErrors });
      showErrors(found);
      return;
    }
    setSaving(true);
    const { id: postId, ...fields } = form;
    const payload = { ...fields, status, published_at: fromLocalDatetime(form.published_at) };
    const result = await api.savePost(postId ? { id: postId, ...payload } : payload);
    setSaving(false);
    if (result.status === 401) return;

    if (!result.ok) {
      const code = result.data?.error;
      announce("error", txt.errors[code] ?? txt.errors.fallback);
      if (result.data?.field) showErrors({ [result.data.field]: code });
      return;
    }

    const message = { published: txt.savedPublished, archived: txt.savedArchived }[status] ?? txt.saved;
    const savedForm = toForm(result.data.post);
    setForm(savedForm);
    setSaved(savedForm);
    setErrors({});
    setSlugTouched(true);
    if (isNew) {
      navigate(`/admin/blog/${savedForm.id}/editar`, { replace: true, state: { notice: message } });
      return;
    }
    announce("info", message);
  }

  function fieldProps(field, describedBy = []) {
    const ids = [...describedBy];
    if (errors[field]) ids.unshift(`post-${field}-error`);
    return {
      id: `post-${field}`,
      name: field,
      value: form[field],
      onChange: (event) => update(field, event.target.value),
      "aria-invalid": errors[field] ? true : undefined,
      "aria-describedby": ids.length ? ids.join(" ") : undefined,
    };
  }

  // A plain function (not a component), so the message is not remounted on every render.
  function fieldError(field) {
    if (!errors[field]) return null;
    return (
      <p id={`post-${field}-error`} className="ui-field-error text-sm">
        {txt.errors[errors[field]] ?? txt.errors.fallback}
      </p>
    );
  }

  function onTabKey(event) {
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    const next = event.key === "Home" ? "pt" : event.key === "End" ? "en" : tab === "pt" ? "en" : "pt";
    setTab(next);
    document.getElementById(`post-tab-${next}`)?.focus();
  }

  const pageTitle = isNew ? txt.editorNew : txt.editorEdit;

  if (loadError) {
    return (
      <PageTemplate width="wide">
        <Link to="/admin/blog" className="text-sm text-cyan-300 hover:text-cyan-200">
          ← {txt.backToList}
        </Link>
        <div className="mt-6">
          <Notice tone="error">{loadError}</Notice>
        </div>
      </PageTemplate>
    );
  }

  if (!form) {
    return (
      <PageTemplate width="wide">
        <p className="text-sm text-slate-400">{txt.loadingPost}</p>
      </PageTemplate>
    );
  }

  const cover = form.cover_image_url.trim();

  return (
    <PageTemplate width="wide">
      <Link to="/admin/blog" className="inline-flex items-center gap-2 text-sm text-cyan-300 hover:text-cyan-200 transition">
        <span aria-hidden="true">←</span>
        <span>{txt.backToList}</span>
      </Link>

      <div className="admin-blog-editor-header mt-6">
        <div>
          <PageTitle className="text-white">{pageTitle}</PageTitle>
          <p className="mt-2 flex flex-wrap items-center gap-3">
            {!isNew && (
              <span className={`admin-blog-badge admin-blog-badge--${saved.status}`}>{statusLabel(txt, saved.status)}</span>
            )}
            {dirty && <span className="admin-blog-dirty">{txt.unsavedBadge}</span>}
          </p>
        </div>
        <div className="admin-blog-editor-actions">
          <Button variant="secondary" onClick={() => setPreview((value) => !value)} aria-pressed={preview}>
            {preview ? txt.backToEdit : txt.preview}
          </Button>
          <Button variant="secondary" disabled={saving} onClick={() => save("draft")}>
            {saving ? txt.saving : txt.saveDraft}
          </Button>
          {!isNew && (
            <Button variant="secondary" disabled={saving} onClick={() => save("archived")}>
              {txt.archive}
            </Button>
          )}
          <Button variant="primary" disabled={saving} onClick={() => save("published")}>
            {txt.publish}
          </Button>
        </div>
      </div>

      <div ref={feedbackRef} tabIndex={-1} className="mb-6 outline-none">
        {feedback && <Notice tone={feedback.tone}>{feedback.message}</Notice>}
      </div>

      {preview && (
        <section aria-labelledby="post-preview-heading">
          <h2 id="post-preview-heading" className="sr-only">
            {txt.preview}
          </h2>
          <div className="flex flex-wrap items-end justify-between gap-4">
            <Notice tone="info">{txt.previewNotice}</Notice>
            <div className="ui-field">
              <label htmlFor="post-preview-lang">{txt.previewLanguage}</label>
              <Select id="post-preview-lang" value={previewLang} onChange={(event) => setPreviewLang(event.target.value)}>
                <option value="pt">{txt.langPt}</option>
                <option value="en">{txt.langEn}</option>
              </Select>
            </div>
          </div>
          <div lang={previewLang === "en" ? "en" : "pt-BR"} className="max-w-4xl">
            <BlogPostView
              post={{ ...form, published_at: fromLocalDatetime(form.published_at) ?? nowLocal() }}
              isEn={previewLang === "en"}
              headingLevel={2}
            />
          </div>
        </section>
      )}

      <form
        hidden={preview}
        className="admin-blog-editor"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          save(form.status);
        }}
      >
        <Panel as="section" layout="plain" aria-label={txt.contentTabs}>
          <div role="tablist" aria-label={txt.contentTabs} className="admin-blog-tabs">
            {LANGS.map((lang) => {
              const hasError = Object.keys(errors).some((field) => field.endsWith(`_${lang}`));
              return (
                <button
                  key={lang}
                  type="button"
                  role="tab"
                  id={`post-tab-${lang}`}
                  aria-selected={tab === lang}
                  aria-controls={`post-panel-${lang}`}
                  tabIndex={tab === lang ? 0 : -1}
                  className="admin-blog-tab"
                  onClick={() => setTab(lang)}
                  onKeyDown={onTabKey}
                >
                  {lang === "pt" ? txt.langPt : txt.langEn}
                  {hasError && (
                    <span className="admin-blog-tab-error" aria-hidden="true">
                      •
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {LANGS.map((lang) => (
            <div
              key={lang}
              role="tabpanel"
              id={`post-panel-${lang}`}
              aria-labelledby={`post-tab-${lang}`}
              hidden={tab !== lang}
              className="grid gap-6"
              lang={lang === "en" ? "en" : "pt-BR"}
            >
              <div className="admin-blog-field">
                <label htmlFor={`post-title_${lang}`}>
                  {txt.fieldTitle} ({lang.toUpperCase()})
                </label>
                <Input type="text" maxLength={POST_LIMITS.title} {...fieldProps(`title_${lang}`)} />
                {fieldError(`title_${lang}`)}
              </div>

              <div className="admin-blog-field">
                <label htmlFor={`post-excerpt_${lang}`}>
                  {txt.fieldExcerpt} ({lang.toUpperCase()})
                </label>
                <Textarea rows={4} className="admin-blog-excerpt" maxLength={POST_LIMITS.excerpt} {...fieldProps(`excerpt_${lang}`)} />
                {fieldError(`excerpt_${lang}`)}
              </div>

              <div className="admin-blog-field">
                <label htmlFor={`post-content_${lang}`}>
                  {txt.fieldContent} ({lang.toUpperCase()})
                </label>
                <Textarea
                  className="admin-blog-content"
                  {...fieldProps(`content_${lang}`, [`post-content_${lang}-hint`, `post-content_${lang}-count`])}
                />
                <div className="admin-blog-help-row">
                  <p id={`post-content_${lang}-hint`} className="admin-blog-help">
                    {txt.contentHint}
                  </p>
                  <p id={`post-content_${lang}-count`} className="admin-blog-help">
                    {txt.characters(form[`content_${lang}`].length, POST_LIMITS.content)}
                  </p>
                </div>
                {fieldError(`content_${lang}`)}
              </div>
            </div>
          ))}
        </Panel>

        <Panel as="section" layout="plain" aria-labelledby="post-settings-heading" className="grid gap-6">
          <h2 id="post-settings-heading" className="text-lg font-semibold text-white">
            {txt.settingsTitle}
          </h2>

          <div className="admin-blog-field">
            <label htmlFor="post-slug">{txt.fieldSlug}</label>
            <Input
              type="text"
              maxLength={POST_LIMITS.slug}
              autoComplete="off"
              spellCheck={false}
              {...fieldProps("slug", ["post-slug-hint"])}
              onChange={(event) => {
                setSlugTouched(true);
                update("slug", event.target.value.toLowerCase());
              }}
            />
            <p id="post-slug-hint" className="admin-blog-help">
              {txt.slugHint(form.slug)}
            </p>
            {fieldError("slug")}
            <button
              type="button"
              className="admin-blog-action justify-self-start"
              disabled={!form.title_pt.trim()}
              onClick={() => {
                setSlugTouched(false);
                update("slug", slugify(form.title_pt, { fallback: "" }));
              }}
            >
              {txt.slugRegenerate}
            </button>
          </div>

          <div className="admin-blog-field">
            <label htmlFor="post-cover_image_url">{txt.fieldCover}</label>
            <Input type="url" maxLength={POST_LIMITS.cover} {...fieldProps("cover_image_url", ["post-cover-hint"])} />
            <p id="post-cover-hint" className="admin-blog-help">
              {txt.coverHint}
            </p>
            {fieldError("cover_image_url")}
            {cover && coverCanPreview(cover) && failedCover !== cover && (
              <img src={cover} alt={txt.coverPreview} className="admin-blog-cover" loading="lazy" onError={() => setFailedCover(cover)} />
            )}
            {cover && failedCover === cover && <p className="admin-blog-help">{txt.coverError}</p>}
          </div>

          <div className="admin-blog-field">
            <label htmlFor="post-status">{txt.fieldStatus}</label>
            <Select {...fieldProps("status")}>
              <option value="draft">{txt.statusDraft}</option>
              <option value="published">{txt.statusPublished}</option>
              <option value="archived">{txt.statusArchived}</option>
            </Select>
            {fieldError("status")}
          </div>

          <div className="admin-blog-field">
            <label htmlFor="post-published_at">{txt.fieldPublishedAt}</label>
            <Input type="datetime-local" {...fieldProps("published_at", ["post-published-hint"])} />
            <p id="post-published-hint" className="admin-blog-help">
              {txt.publishedAtHint}
            </p>
            {fieldError("published_at")}
          </div>

          <Button type="submit" variant="secondary" disabled={saving}>
            {saving ? txt.saving : `${txt.save} (${statusLabel(txt, form.status)})`}
          </Button>
        </Panel>
      </form>
    </PageTemplate>
  );
}
