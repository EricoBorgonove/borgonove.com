import { test, expect } from "@playwright/test";

// Runs on the dev server that has a Turnstile site key (playwright.config.js).
// The Cloudflare script is replaced by a fake that records the render options
// and hands out tokens, so the test needs no network.
test.use({ baseURL: "http://127.0.0.1:5174" });

const FAKE_TURNSTILE = `
window.__turnstile = { renders: [], resets: 0 };
(function () {
  const widgets = {};
  let next = 0;
  function issue(id) {
    const widget = widgets[id];
    widget.count += 1;
    const token = "token-" + id + "-" + widget.count;
    setTimeout(() => widget.options.callback(token), 30);
  }
  window.turnstile = {
    render(element, options) {
      const id = String(next++);
      const box = document.createElement("div");
      box.setAttribute("data-fake-turnstile", id);
      box.style.width = "300px";
      box.style.height = "65px";
      box.textContent = "Turnstile " + options.theme + " " + options.language;
      element.appendChild(box);
      widgets[id] = { options, box, count: 0 };
      window.__turnstile.renders.push({
        id,
        sitekey: options.sitekey,
        appearance: options.appearance,
        theme: options.theme,
        language: options.language,
        execution: options.execution,
      });
      issue(id);
      return id;
    },
    reset(id) {
      window.__turnstile.resets += 1;
      issue(id);
    },
    remove(id) {
      widgets[id]?.box.remove();
      delete widgets[id];
    },
    execute() {},
  };
})();
`;

async function setup(page, { language = "pt", theme = "dark" } = {}) {
  await page.addInitScript(
    ([lang, mode]) => {
      localStorage.setItem("site-language", lang);
      localStorage.setItem("site-theme", mode);
      localStorage.setItem("borgonove_cookie_consent", "accepted");
    },
    [language, theme],
  );
  await page.route("https://challenges.cloudflare.com/turnstile/**", (route) =>
    route.fulfill({ contentType: "application/javascript", body: FAKE_TURNSTILE }),
  );
}

const renders = (page) => page.evaluate(() => window.__turnstile.renders);

async function fillValid(page) {
  await page.getByLabel("Nome").fill("Ana Souza");
  await page.getByLabel("E-mail").fill("ana@example.com");
  await page.getByLabel("Assunto").selectOption("parceria");
  await page.getByLabel("Mensagem").fill("Olá! Quero conversar sobre uma parceria.");
  await page.getByRole("checkbox", { name: /Concordo com o uso dos meus dados/ }).check();
}

test("widget sempre visível, acima do botão Enviar, no tema e idioma do site", async ({ page }) => {
  await setup(page);
  await page.goto("/contato");

  const widget = page.locator("[data-fake-turnstile]");
  await expect(widget).toBeVisible();
  const area = await page.getByTestId("turnstile").boundingBox();
  const button = await page.getByRole("button", { name: "Enviar mensagem" }).boundingBox();
  expect(area.height).toBeGreaterThanOrEqual(65);
  expect(area.y + area.height).toBeLessThanOrEqual(button.y);

  const [first] = await renders(page);
  expect(first).toEqual({
    id: "0",
    sitekey: "1x00000000000000000000AA",
    appearance: "always",
    theme: "dark",
    language: "pt-br",
    execution: undefined,
  });

  // Switching the site theme renders the widget again in the new theme.
  await page.getByRole("button", { name: "Ativar modo claro" }).first().click();
  await expect(widget).toHaveText("Turnstile light pt-br");
  expect((await renders(page)).at(-1).theme).toBe("light");
  await expect(page.locator("[data-fake-turnstile]")).toHaveCount(1);
});

test("em inglês e no tema claro o widget usa en e light", async ({ page }) => {
  await setup(page, { language: "en", theme: "light" });
  await page.goto("/contato");
  await expect(page.locator("[data-fake-turnstile]")).toHaveText("Turnstile light en");
});

test("o envio manda o token do widget e cada envio usa um token novo", async ({ page }) => {
  await setup(page);
  const tokens = [];
  await page.route("**/api/contact", async (route) => {
    tokens.push(route.request().postDataJSON().turnstileToken);
    return route.fulfill({ json: { ok: true } });
  });
  await page.goto("/contato");
  await expect(page.locator("[data-fake-turnstile]")).toBeVisible();

  await fillValid(page);
  await page.getByRole("button", { name: "Enviar mensagem" }).click();
  await expect(page.getByRole("status")).toHaveText(/Mensagem enviada/);

  await fillValid(page);
  await page.getByRole("button", { name: "Enviar mensagem" }).click();
  await expect.poll(() => tokens.length).toBe(2);
  expect(tokens).toEqual(["token-0-1", "token-0-2"]);
  expect(await page.evaluate(() => window.__turnstile.resets)).toBe(2);
});

test("o servidor recusando o token mostra o erro do captcha", async ({ page }) => {
  await setup(page);
  await page.route("**/api/contact", (route) =>
    route.fulfill({ status: 403, json: { ok: false, error: "CAPTCHA_INVALIDO" } }),
  );
  await page.goto("/contato");
  await fillValid(page);
  await page.getByRole("button", { name: "Enviar mensagem" }).click();
  await expect(page.getByRole("status")).not.toHaveText("");
  await expect(page.getByRole("status")).toHaveClass(/text-red-400/);
});
