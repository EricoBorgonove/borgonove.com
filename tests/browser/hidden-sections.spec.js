import { test, expect } from "@playwright/test";

// Blog and admin depend on the PHP API, which production does not run
// (src/config/features.js). Their links stay hidden until they are migrated.

function setup(page, language = "pt") {
  return page.addInitScript((value) => {
    localStorage.setItem("site-language", value);
    localStorage.setItem("borgonove_cookie_consent", "accepted");
  }, language);
}

test("menu, menu mobile e busca não mostram Blog nem Área administrativa", async ({ page }) => {
  await setup(page);
  const adminRequests = [];
  page.on("request", (request) => {
    if (request.url().includes("/api/admin/")) adminRequests.push(request.url());
  });

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  const header = page.locator("header");
  await expect(header.getByRole("link", { name: "Disciplinas" }).first()).toBeVisible();
  await expect(header.getByRole("link", { name: "Blog" })).toHaveCount(0);
  await expect(header.locator('a[href="/admin"]')).toHaveCount(0);

  await page.getByRole("button", { name: "Buscar" }).first().click();
  await page.getByRole("searchbox").first().fill("blog");
  await expect(page.getByText("Nenhum resultado encontrado.").first()).toBeVisible();
  await page.getByRole("searchbox").first().fill("administrativa");
  await expect(page.getByText("Nenhum resultado encontrado.").first()).toBeVisible();

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.getByRole("button", { name: /Abrir menu|Open menu/ }).click();
  await expect(header.getByRole("link", { name: "Utilidades" }).last()).toBeVisible();
  await expect(header.getByRole("link", { name: "Blog" })).toHaveCount(0);
  await expect(header.locator('a[href="/admin"]')).toHaveCount(0);

  // No session check on public pages while the admin is disabled.
  expect(adminRequests).toEqual([]);
});

test("/blog fica fora do índice enquanto estiver desativado", async ({ page }) => {
  await setup(page);
  await page.goto("/blog");
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", "noindex, nofollow");
});

test("Aviso de Privacidade cita o Turnstile, a finalidade e o prazo de guarda", async ({ page }) => {
  await setup(page);
  await page.goto("/aviso-de-privacidade");
  const main = page.locator("main");
  await expect(main).toContainText("Cloudflare Turnstile");
  await expect(main).toContainText("por até 12 meses após o último contato");
  await expect(main).toContainText("Os dados do formulário não são usados para outra finalidade.");
  await expect(main).toContainText("Última atualização: 6 de dezembro de 2026.");

  await setup(page, "en");
  await page.goto("/aviso-de-privacidade");
  await expect(page.locator('main[aria-busy="false"]')).toBeVisible({ timeout: 15000 });
  await expect(main).toContainText("Cloudflare Turnstile");
  await expect(main).toContainText("for up to 12 months after the last contact");
  await expect(main).toContainText("Last updated: December 6, 2026.");
});
