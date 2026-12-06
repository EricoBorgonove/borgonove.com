import { test, expect } from "@playwright/test";

function setLanguage(page, language) {
  return page.addInitScript((value) => {
    localStorage.setItem("site-language", value);
    localStorage.setItem("borgonove_cookie_consent", "accepted");
  }, language);
}

const description = (page) => page.locator('meta[name="description"]');
const canonical = (page) => page.locator('link[rel="canonical"]');

test("cada rota define title, description, canonical e Open Graph", async ({ page }) => {
  await setLanguage(page, "pt");
  await page.goto("/disciplinas/postgresql/bancos-temporais");
  await expect(page).toHaveTitle("Bancos de Dados Temporais no PostgreSQL | Borgonove Tech");
  await expect(description(page)).toHaveAttribute("content", /bitemporais/);
  await expect(canonical(page)).toHaveAttribute("href", "https://borgonove.tech/disciplinas/postgresql/bancos-temporais");
  await expect(page.locator('meta[property="og:title"]')).toHaveAttribute("content", /Bancos de Dados Temporais/);
  await expect(page.locator('meta[property="og:image"]')).toHaveAttribute("content", "https://borgonove.tech/og-image.jpg");

  await page.goto("/utilidades/imc");
  await expect(page).toHaveTitle(/^Calculadora de IMC \| Borgonove Tech$/);
});

test("navegação no cliente atualiza o head", async ({ page }) => {
  await setLanguage(page, "pt");
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await expect(page).toHaveTitle(/^Borgonove Tech \| /);
  await page.locator("header").getByRole("link", { name: "Disciplinas" }).click();
  await expect(page).toHaveTitle("Disciplinas | Borgonove Tech");
  await expect(canonical(page)).toHaveAttribute("href", "https://borgonove.tech/disciplinas");
});

test("páginas dinâmicas usam os próprios dados", async ({ page }) => {
  await setLanguage(page, "pt");
  await page.goto("/disciplinas/arquitetura-software/introducao-e-fundamentos");
  await expect(page).toHaveTitle("Introdução e Fundamentos da Arquitetura de Software | Borgonove Tech");
  await expect(page.locator('meta[property="og:type"]')).toHaveAttribute("content", "article");
});

test("alias aponta o canonical para a URL principal e admin não é indexado", async ({ page }) => {
  await setLanguage(page, "pt");
  await page.goto("/disciplinas/postgresql/tabelas");
  await expect(canonical(page)).toHaveAttribute("href", "https://borgonove.tech/disciplinas/postgresql/material-apoio");

  await page.goto("/rota-que-nao-existe");
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", "noindex, nofollow");
  await expect(canonical(page)).toHaveCount(0);
});

test("o head acompanha o idioma inglês", async ({ page }) => {
  await setLanguage(page, "en");
  await page.goto("/disciplinas");
  await expect(page).toHaveTitle("Subjects | Borgonove Tech");
  await expect(page.locator('meta[property="og:locale"]')).toHaveAttribute("content", "en_US");
});

test("dados da busca só carregam quando a busca abre", async ({ page }) => {
  await setLanguage(page, "pt");
  await page.setViewportSize({ width: 1440, height: 900 });
  const requested = [];
  page.on("request", (request) => requested.push(request.url()));

  await page.goto("/");
  await expect(page.locator("main")).toBeVisible();
  expect(requested.some((url) => url.includes("postgresqlExercises"))).toBe(false);

  await page.getByRole("button", { name: "Buscar" }).first().click();
  await expect.poll(() => requested.some((url) => url.includes("postgresqlExercises"))).toBe(true);
  // Exercise lists exist only in the lazily loaded data.
  await page.getByRole("searchbox").first().fill("Lista Clínica Veterinária");
  await expect(page.getByRole("button", { name: /Lista Clínica Veterinária/ }).first()).toBeVisible();
});
