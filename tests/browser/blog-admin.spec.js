import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { E2E_ADMIN } from "../support/e2e-api-server.config.mjs";

// Admin blog against the Node API (tests/support/e2e-api-server.mjs, with an
// in-memory database). The server is shared by tests running in parallel,
// so every test uses its own titles and filters the list by them.

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("site-language", "pt");
    localStorage.setItem("borgonove_cookie_consent", "accepted");
  });
});

async function login(page, path = "/admin/blog") {
  await page.goto(path);
  await expect(page).toHaveURL(/\/admin\/login$/);
  await page.getByLabel("Usuário").fill(E2E_ADMIN.username);
  await page.getByLabel("Senha").fill(E2E_ADMIN.password);
  await page.getByRole("button", { name: /Entrar na área administrativa/ }).click();
  await expect(page).toHaveURL(new RegExp(`${path.replace(/\//g, "\\/")}$`));
}

function unique(label) {
  return `${label} ${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`;
}

function slugOf(title) {
  return title
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

/** Creates a post in the editor and returns to the list filtered by its title. */
async function createDraft(page, title, content = "Primeiro parágrafo.\n\nSegundo parágrafo.") {
  await page.getByRole("link", { name: "Novo post" }).first().click();
  await expect(page).toHaveURL(/\/admin\/blog\/novo$/);
  await page.getByLabel("Título (PT)").fill(title);
  await page.getByLabel("Conteúdo (PT)").fill(content);
  await page.getByRole("button", { name: "Salvar rascunho" }).click();
  await expect(page).toHaveURL(/\/admin\/blog\/\d+\/editar$/);
  await expect(page.getByRole("status").filter({ hasText: "Post salvo." })).toBeVisible();
  await page.getByRole("link", { name: "Voltar para a lista" }).click();
  await expect(page).toHaveURL(/\/admin\/blog$/);
  await page.getByLabel("Buscar por título ou slug").fill(title);
  await expect(page.getByText("1 post", { exact: true })).toBeVisible();
}

const row = (page, title) => page.locator("tbody tr").filter({ hasText: title });

test("senha errada mostra a mensagem genérica", async ({ page }) => {
  await page.goto("/admin/login");
  await page.getByLabel("Usuário").fill(E2E_ADMIN.username);
  await page.getByLabel("Senha").fill("senha-errada");
  await page.getByRole("button", { name: /Entrar na área administrativa/ }).click();
  await expect(page.getByText("Usuário ou senha inválidos.")).toBeVisible();
  await expect(page).toHaveURL(/\/admin\/login$/);
});

test("rascunho > publicar > arquivar (404 no site) > voltar a rascunho > excluir com confirmação", async ({ page }) => {
  const title = unique("Ciclo de vida");
  const slug = slugOf(title);
  await login(page);
  await createDraft(page, title);

  const line = row(page, title);
  await expect(line.locator(".admin-blog-badge")).toHaveText("Rascunho");
  await expect(line.getByText(slug, { exact: true })).toBeVisible();
  await expect(line.getByRole("link", { name: /Ver no site/ })).toHaveCount(0);
  expect((await page.request.get(`/api/blog/posts.php?slug=${slug}`)).status()).toBe(404);

  // Publish: the date becomes "now" and the post shows on the site.
  await line.getByRole("button", { name: "Publicar" }).click();
  await expect(page.getByRole("status").filter({ hasText: `"${title}" foi publicado.` })).toBeVisible();
  await expect(line.locator(".admin-blog-badge")).toHaveText("Publicado");
  await expect(line.locator("td").nth(3)).not.toHaveText("Sem data");
  const view = line.getByRole("link", { name: /Ver no site/ });
  await expect(view).toHaveAttribute("href", `/blog/${slug}`);
  await expect(view).toHaveAttribute("target", "_blank");

  const site = await page.context().newPage();
  await site.goto(`/blog/${slug}`);
  await expect(site.getByRole("heading", { name: title })).toBeVisible();
  await expect(site.getByText("Segundo parágrafo.")).toBeVisible();
  await site.goto("/blog");
  await expect(site.getByRole("heading", { name: title })).toBeVisible();

  // Archive: gone from the site, still in the admin.
  await line.getByRole("button", { name: "Arquivar" }).click();
  await expect(page.getByRole("status").filter({ hasText: "foi arquivado" })).toBeVisible();
  await expect(line.locator(".admin-blog-badge")).toHaveText("Arquivado");
  expect((await page.request.get(`/api/blog/posts.php?slug=${slug}`)).status()).toBe(404);
  expect(await (await page.request.get("/sitemap-blog.xml")).text()).not.toContain(slug);
  await site.goto(`/blog/${slug}`);
  await expect(site.getByText("Artigo nao encontrado.")).toBeVisible();
  await site.goto("/blog");
  await expect(site.getByRole("heading", { name: title })).toHaveCount(0);
  await site.close();

  await page.getByLabel("Status", { exact: true }).selectOption("archived");
  await expect(row(page, title)).toHaveCount(1);
  await page.getByLabel("Status", { exact: true }).selectOption("published");
  await expect(page.getByText("Nenhum post encontrado.")).toBeVisible();
  await page.getByLabel("Status", { exact: true }).selectOption("all");

  // Back to draft.
  await line.getByRole("button", { name: "Voltar a rascunho" }).click();
  await expect(page.getByRole("status").filter({ hasText: "voltou a rascunho" })).toBeVisible();
  await expect(line.locator(".admin-blog-badge")).toHaveText("Rascunho");

  // Delete: Escape cancels; the dialog names the post and warns.
  await line.getByRole("button", { name: "Excluir" }).click();
  const dialog = page.getByRole("dialog", { name: "Excluir post?" });
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText(`O post "${title}" será excluído definitivamente.`);
  await expect(dialog).toContainText("Esta ação não pode ser desfeita.");
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(line).toHaveCount(1);

  await line.getByRole("button", { name: "Excluir" }).click();
  await expect(dialog).toBeVisible();
  // Keyboard only: Tab reaches the confirm button.
  const confirm = dialog.getByRole("button", { name: "Excluir definitivamente" });
  for (let i = 0; i < 5 && !(await confirm.evaluate((el) => el === document.activeElement)); i += 1) {
    await page.keyboard.press("Tab");
  }
  await expect(confirm).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("status").filter({ hasText: `"${title}" foi excluído.` })).toBeVisible();
  await expect(line).toHaveCount(0);
  await expect(page.getByText("Nenhum post encontrado.")).toBeVisible();
});

test("editor: validação por campo, slug automático e único, abas PT/EN, pré-visualização e aviso de saída", async ({ page }) => {
  const title = unique("Editor completo");
  const slug = slugOf(title);
  await login(page, "/admin/blog/novo");

  // Publishing an empty post: title first, then content.
  await page.getByRole("button", { name: "Publicar" }).click();
  await expect(page.getByRole("status").or(page.getByRole("alert")).filter({ hasText: "Revise os campos destacados." })).toBeVisible();
  const titlePt = page.getByLabel("Título (PT)");
  await expect(titlePt).toBeFocused();
  await expect(titlePt).toHaveAttribute("aria-invalid", "true");
  await expect(titlePt).toHaveAccessibleDescription(/Informe o título/);

  await titlePt.fill(title);
  await expect(page.getByLabel("Slug (endereço do post)")).toHaveValue(slug);
  await page.getByRole("button", { name: "Publicar" }).click();
  const contentPt = page.getByLabel("Conteúdo (PT)");
  await expect(contentPt).toBeFocused();
  await expect(contentPt).toHaveAccessibleDescription(/Escreva o conteúdo antes de publicar/);

  // Large content area with hint and counter.
  await contentPt.fill("Parágrafo A do editor.\n\nParágrafo B com <b>tag</b>.");
  await expect(page.getByText("51 de 200.000 caracteres")).toBeVisible();
  await expect(contentPt).toHaveAccessibleDescription(/Separe os parágrafos com uma linha em branco/);
  const box = await contentPt.boundingBox();
  expect(box.height).toBeGreaterThanOrEqual(0.6 * page.viewportSize().height - 2);

  // EN tab, reached with the keyboard.
  await page.getByRole("tab", { name: "Português" }).focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("tab", { name: "Inglês" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("tab", { name: "Inglês" })).toBeFocused();
  await expect(page.getByLabel("Título (PT)")).toBeHidden();
  await page.getByLabel("Título (EN)").fill("Full editor");
  await page.getByLabel("Conteúdo (EN)").fill("English paragraph.");

  // Preview with the same component as the public page, nothing saved.
  await page.getByRole("button", { name: "Pré-visualizar" }).click();
  await expect(page.getByText("Nada foi salvo.")).toBeVisible();
  const previewArticle = page.locator("article");
  await expect(previewArticle.getByRole("heading", { level: 2, name: title })).toBeVisible();
  await expect(previewArticle.getByText("Parágrafo B com <b>tag</b>.")).toBeVisible();
  await expect(page.getByLabel("Conteúdo (PT)")).toBeHidden();
  await page.getByLabel("Idioma da pré-visualização").selectOption("en");
  await expect(page.getByRole("heading", { level: 2, name: "Full editor" })).toBeVisible();
  await page.getByRole("button", { name: "Voltar à edição" }).click();
  await page.getByRole("tab", { name: "Português" }).click();

  // Invalid slug, then a slug used by another post.
  const slugField = page.getByLabel("Slug (endereço do post)");
  await slugField.fill("com espaço");
  await page.getByRole("button", { name: "Salvar rascunho" }).click();
  await expect(slugField).toBeFocused();
  await expect(slugField).toHaveAccessibleDescription(/Use só letras minúsculas/);
  await slugField.fill(slug);
  await page.getByRole("button", { name: "Publicar" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Post salvo e publicado." })).toBeVisible();
  await expect(page.locator(".admin-blog-badge")).toHaveText("Publicado");

  await page.getByRole("link", { name: "Voltar para a lista" }).click();
  await page.getByRole("link", { name: "Novo post" }).first().click();
  await page.getByLabel("Título (PT)").fill(`${title} repetido`);
  await page.getByLabel("Slug (endereço do post)").fill(slug);
  await page.getByRole("button", { name: "Salvar rascunho" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Este slug já é usado por outro post." })).toBeVisible();
  await expect(page.getByLabel("Slug (endereço do post)")).toHaveAttribute("aria-invalid", "true");

  // Unsaved changes: leaving asks first.
  await expect(page.getByText("Alterações não salvas")).toBeVisible();
  page.once("dialog", (dialog) => dialog.dismiss());
  await page.getByRole("link", { name: "Voltar para a lista" }).click();
  await expect(page).toHaveURL(/\/admin\/blog\/novo$/);
  page.once("dialog", (dialog) => {
    expect(dialog.message()).toBe("Há alterações não salvas. Sair mesmo assim?");
    return dialog.accept();
  });
  await page.getByRole("link", { name: "Voltar para a lista" }).click();
  await expect(page).toHaveURL(/\/admin\/blog$/);

  // Editing the published post keeps its slug.
  await page.getByLabel("Buscar por título ou slug").fill(slug);
  await expect(page.getByText("1 post", { exact: true })).toBeVisible();
  await row(page, title).getByRole("link", { name: "Editar" }).click();
  await expect(page.getByLabel("Título (PT)")).toHaveValue(title);
  await expect(page.getByLabel("Slug (endereço do post)")).toHaveValue(slug);
  await expect(page.getByRole("button", { name: "Arquivar" })).toBeVisible();
});

test("lista vazia mostra o convite para criar o primeiro post", async ({ page }) => {
  await login(page);
  await page.route("**/api/admin/blog/posts.php*", (route) => route.fulfill({ json: { ok: true, posts: [] } }));
  await page.reload();
  await expect(page.getByText("Nenhum post ainda.")).toBeVisible();
  await expect(page.getByText("Crie o primeiro.")).toBeVisible();
});

test("em tela estreita a tabela vira cartões com as ações em texto", async ({ page }) => {
  const title = unique("Cartão móvel");
  await login(page);
  await createDraft(page, title);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator("table.admin-blog-table")).toBeHidden();
  const card = page.locator(".admin-blog-card").filter({ hasText: title });
  await expect(card).toBeVisible();
  await expect(card.getByRole("group", { name: `Ações para ${title}` })).toBeVisible();
  for (const name of ["Editar", "Publicar", "Excluir"]) await expect(card.getByRole(name === "Editar" ? "link" : "button", { name })).toBeVisible();
});

test("logout encerra a sessão do admin", async ({ page }) => {
  await login(page, "/admin");
  await page.getByRole("button", { name: "Sair" }).click();
  await expect(page).toHaveURL(/\/admin\/login$/);
  expect((await (await page.request.get("/api/admin/session.php")).json()).authenticated).toBe(false);
  await page.goto("/admin/blog/novo");
  await expect(page).toHaveURL(/\/admin\/login$/);
});

async function audit(page) {
  const result = await new AxeBuilder({ page }).include("main").withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
  expect(result.violations).toEqual([]);
}

test("lista e editor passam no axe, nos temas escuro e claro, e em inglês", async ({ page }) => {
  const title = unique("Acessível");
  await login(page);
  await createDraft(page, title);
  await audit(page);
  await row(page, title).getByRole("button", { name: "Excluir" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  const result = await new AxeBuilder({ page }).include("dialog").withTags(["wcag2a", "wcag2aa"]).analyze();
  expect(result.violations).toEqual([]);
  await page.keyboard.press("Escape");

  await row(page, title).getByRole("link", { name: "Editar" }).click();
  await expect(page.getByLabel("Título (PT)")).toHaveValue(title);
  await audit(page);

  await page.getByRole("button", { name: "Ativar modo claro" }).first().click();
  await audit(page);

  await page.evaluate(() => localStorage.setItem("site-language", "en"));
  await page.addInitScript(() => localStorage.setItem("site-language", "en"));
  await page.goto("/admin/blog");
  await expect(page.getByRole("heading", { level: 1, name: "Blog posts" })).toBeVisible();
  await page.getByLabel("Search by title or slug").fill(title);
  await expect(row(page, title).getByRole("button", { name: "Publish" })).toBeVisible();
  await row(page, title).getByRole("link", { name: "Edit" }).click();
  await expect(page.getByRole("button", { name: "Save draft" })).toBeVisible();
  await expect(page.getByLabel("Title (PT)")).toHaveValue(title);
  await audit(page);
});
