import { test, expect } from "@playwright/test";
import { E2E_ADMIN } from "../support/e2e-api-server.config.mjs";

// Full flow against the Node API (tests/support/e2e-api-server.mjs, with an
// in-memory database): login > create a post > read it on /blog > logout.

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("site-language", "pt");
    localStorage.setItem("borgonove_cookie_consent", "accepted");
  });
});

test("senha errada mostra a mensagem genérica", async ({ page }) => {
  await page.goto("/admin/login");
  await page.getByLabel("Usuário").fill(E2E_ADMIN.username);
  await page.getByLabel("Senha").fill("senha-errada");
  await page.getByRole("button", { name: /Entrar na área administrativa/ }).click();
  await expect(page.getByText("Usuário ou senha inválidos.")).toBeVisible();
  await expect(page).toHaveURL(/\/admin\/login$/);
});

test("login > criar post > ver em /blog > logout", async ({ page }) => {
  const title = `Post de teste ${Date.now()}`;
  const slug = title.toLowerCase().replace(/\s+/g, "-");

  await page.goto("/admin/blog");
  await expect(page).toHaveURL(/\/admin\/login$/);
  await page.getByLabel("Usuário").fill(E2E_ADMIN.username);
  await page.getByLabel("Senha").fill(E2E_ADMIN.password);
  await page.getByRole("button", { name: /Entrar na área administrativa/ }).click();
  await expect(page).toHaveURL(/\/admin\/blog$/);

  await page.getByLabel(/T[ií]tulo \(PT\)/).fill(title);
  await page.getByLabel(/T[ií]tulo \(EN\)/).fill(`Test post ${title.slice(-13)}`);
  await page.getByLabel(/Resumo \(PT\)/).fill("Resumo do post criado pelo teste.");
  await page.getByLabel(/Conte[uú]do \(PT\)/).fill("Primeiro parágrafo.\n\nSegundo parágrafo com <b>tag</b> como texto.");
  await page.getByLabel("Status").selectOption("published");
  await page.getByRole("button", { name: /Salvar post/ }).click();
  await expect(page.getByText(/Post salvo com sucesso/)).toBeVisible();
  await expect(page.getByText(title)).toBeVisible();

  await page.goto("/blog");
  const card = page.locator("article").filter({ has: page.getByRole("heading", { name: title }) });
  await expect(card).toContainText("Resumo do post criado pelo teste.");
  await card.getByRole("link", { name: "Ler artigo" }).click();
  await expect(page).toHaveURL(new RegExp(`/blog/${slug}$`));
  await expect(page.getByRole("heading", { name: title })).toBeVisible();
  await expect(page.getByText("Segundo parágrafo com <b>tag</b> como texto.")).toBeVisible();

  const sitemap = await page.request.get("/sitemap-blog.xml");
  expect(await sitemap.text()).toContain(`/blog/${slug}</loc>`);

  await page.goto("/admin");
  await page.getByRole("button", { name: "Sair" }).click();
  await expect(page).toHaveURL(/\/admin\/login$/);
  const session = await page.request.get("/api/admin/session.php");
  expect((await session.json()).authenticated).toBe(false);
  await page.goto("/admin/blog");
  await expect(page).toHaveURL(/\/admin\/login$/);
});
