import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

// /api/contact is always intercepted: these tests never send a real e-mail.

function setup(page, language = "pt") {
  return page.addInitScript((value) => {
    localStorage.setItem("site-language", value);
    localStorage.setItem("borgonove_cookie_consent", "accepted");
  }, language);
}

async function fillValid(page) {
  await page.getByLabel("Nome").fill("Ana Souza");
  await page.getByLabel("E-mail").fill("ana@example.com");
  await page.getByLabel("Assunto").selectOption("parceria");
  await page.getByLabel(/WhatsApp/).pressSequentially("11912345678");
  await page.getByLabel(/Empresa ou instituição/).fill("Escola Exemplo");
  await page.getByLabel("Mensagem").fill("Olá! Quero conversar sobre uma parceria.");
  await page.getByRole("checkbox", { name: /Concordo com o uso dos meus dados/ }).check();
}

async function audit(page) {
  const result = await new AxeBuilder({ page }).include("main").withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
  expect(result.violations).toEqual([]);
}

test.beforeEach(async ({ page }) => {
  await setup(page);
});

test("validação no cliente mostra os erros, foca o primeiro e não chama a API", async ({ page }) => {
  let calls = 0;
  await page.route("**/api/contact", (route) => {
    calls += 1;
    return route.fulfill({ json: { ok: true } });
  });
  await page.goto("/contato");

  await page.getByRole("button", { name: "Enviar mensagem" }).click();

  await expect(page.getByLabel("Nome")).toBeFocused();
  await expect(page.getByRole("status")).toHaveText("Revise os campos destacados.");
  await expect(page.getByLabel("Nome")).toHaveAttribute("aria-invalid", "true");
  await expect(page.getByLabel("Nome")).toHaveAccessibleDescription("Campo obrigatório.");
  await expect(page.getByRole("checkbox", { name: /Concordo/ })).toHaveAccessibleDescription(
    "Marque esta opção para podermos responder.",
  );
  expect(calls).toBe(0);

  await page.getByLabel("Nome").fill("Ana");
  await page.getByLabel("E-mail").fill("ana@");
  await page.getByRole("button", { name: "Enviar mensagem" }).click();
  await expect(page.getByLabel("E-mail")).toBeFocused();
  await expect(page.getByLabel("E-mail")).toHaveAccessibleDescription(/Informe um e-mail válido/);
  await expect(page.getByLabel("Nome")).not.toHaveAttribute("aria-invalid", "true");

  await audit(page);
});

test("máscara de WhatsApp, contador e limite da mensagem", async ({ page }) => {
  await page.goto("/contato");

  const whatsapp = page.getByLabel(/WhatsApp/);
  await whatsapp.pressSequentially("11912345678");
  await expect(whatsapp).toHaveValue("(11) 91234-5678");
  await whatsapp.fill("");
  await whatsapp.pressSequentially("5511912345678999");
  await expect(whatsapp).toHaveValue("+55 (11) 91234-5678");

  const message = page.getByLabel("Mensagem");
  await expect(page.getByText("0 de 2000 caracteres")).toBeVisible();
  await message.fill("Olá");
  await expect(page.getByText("3 de 2000 caracteres")).toBeVisible();
  await expect(message).toHaveAttribute("maxlength", "2000");
  await expect(message).toHaveAccessibleDescription(/3 de 2000 caracteres/);
});

test("envio válido manda o payload esperado, trava o botão e limpa o formulário", async ({ page }) => {
  let payload;
  let release;
  const responded = new Promise((resolve) => {
    release = resolve;
  });
  await page.route("**/api/contact", async (route) => {
    payload = route.request().postDataJSON();
    await responded;
    await route.fulfill({ json: { ok: true } });
  });
  await page.goto("/contato");
  await fillValid(page);

  await page.getByRole("button", { name: "Enviar mensagem" }).click();
  const sendingButton = page.getByRole("button", { name: "Enviando..." });
  await expect(sendingButton).toBeDisabled();
  await expect(page.getByRole("status")).toHaveText("Enviando...");
  release();

  await expect(page.getByRole("status")).toHaveText("Mensagem enviada com sucesso. Responderei em breve.");
  await expect(page.getByRole("button", { name: "Enviar mensagem" })).toBeEnabled();
  await expect(page.getByLabel("Nome")).toHaveValue("");
  await expect(page.getByRole("checkbox", { name: /Concordo/ })).not.toBeChecked();

  expect(payload).toEqual({
    nome: "Ana Souza",
    email: "ana@example.com",
    assunto: "parceria",
    whatsapp: "11912345678",
    empresa: "Escola Exemplo",
    mensagem: "Olá! Quero conversar sobre uma parceria.",
    consentimento: true,
    website: "",
    pagina: "/contato",
    idioma: "pt",
    turnstileToken: "",
  });
});

const SERVER_ERRORS = [
  ["MUITAS_TENTATIVAS", 429, "Muitas mensagens em pouco tempo. Aguarde alguns minutos e tente novamente."],
  ["CAPTCHA_INVALIDO", 403, "Não foi possível confirmar que você não é um robô. Recarregue a página e tente novamente."],
  ["ERRO_ENVIO", 502, "Não foi possível enviar a mensagem agora. Tente novamente mais tarde."],
  ["ORIGEM_INVALIDA", 403, "Envio bloqueado por segurança. Abra o formulário pelo site e tente novamente."],
  ["CAMPO_INVALIDO", 400, "Algum campo está em formato inválido. Revise e tente novamente."],
  ["CODIGO_DESCONHECIDO", 500, "Falha no envio. Tente novamente."],
];

for (const [code, status, message] of SERVER_ERRORS) {
  test(`erro ${code} do servidor vira mensagem amigável`, async ({ page }) => {
    await page.route("**/api/contact", (route) => route.fulfill({ status, json: { ok: false, error: code } }));
    await page.goto("/contato");
    await fillValid(page);
    await page.getByRole("button", { name: "Enviar mensagem" }).click();
    await expect(page.getByRole("status")).toHaveText(message);
    // Data is kept so the visitor can try again.
    await expect(page.getByLabel("Nome")).toHaveValue("Ana Souza");
  });
}

test("erro de campo vindo do servidor marca e foca o campo", async ({ page }) => {
  await page.route("**/api/contact", (route) =>
    route.fulfill({ status: 400, json: { ok: false, error: "WHATSAPP_INVALIDO" } }),
  );
  await page.goto("/contato");
  await fillValid(page);
  await page.getByRole("button", { name: "Enviar mensagem" }).click();
  const whatsapp = page.getByLabel(/WhatsApp/);
  await expect(whatsapp).toBeFocused();
  await expect(whatsapp).toHaveAttribute("aria-invalid", "true");
  await expect(page.getByRole("status")).toHaveText("Confira o número de WhatsApp.");
  await audit(page);
});

test("falha de rede mostra mensagem de conexão", async ({ page }) => {
  await page.route("**/api/contact", (route) => route.abort("internetdisconnected"));
  await page.goto("/contato");
  await fillValid(page);
  await page.getByRole("button", { name: "Enviar mensagem" }).click();
  await expect(page.getByRole("status")).toHaveText("Sem conexão com o servidor. Verifique sua internet e tente novamente.");
});

test("formulário em inglês e link para o Aviso de Privacidade", async ({ page }) => {
  await setup(page, "en");
  let payload;
  await page.route("**/api/contact", (route) => {
    payload = route.request().postDataJSON();
    return route.fulfill({ json: { ok: true } });
  });
  await page.goto("/contato");

  await expect(page.getByLabel("Subject")).toBeVisible();
  await expect(page.getByRole("option", { name: "Project or quote" })).toBeAttached();
  const privacy = page.locator("main").getByRole("link", { name: "Privacy Notice" });
  await expect(privacy).toHaveAttribute("href", "/aviso-de-privacidade");

  const form = page.locator("main form");
  await form.getByLabel("Name").fill("Ana");
  await form.getByLabel("Email").fill("ana@example.com");
  await form.getByLabel("Subject").selectOption("outro");
  await form.getByRole("textbox", { name: "Message", exact: true }).fill("Hello");
  await page.getByRole("checkbox", { name: /I agree/ }).check();
  await page.getByRole("button", { name: "Send message" }).click();
  await expect(page.getByRole("status")).toHaveText("Message sent successfully. I will reply soon.");
  expect(payload.idioma).toBe("en");
  await audit(page);
});

test("o script do Turnstile não é carregado fora da página de contato", async ({ page }) => {
  const requests = [];
  page.on("request", (request) => requests.push(request.url()));
  await page.goto("/");
  await page.goto("/disciplinas");
  expect(requests.some((url) => url.includes("challenges.cloudflare.com"))).toBe(false);
});
