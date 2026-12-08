import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, beforeEach, describe, test } from "node:test";
import nodemailer from "nodemailer";
import { buildApp } from "../server/app.js";
import { buildContactEmail } from "../server/contact.js";
import { readConfig } from "../server/config.js";
import { createRateLimiter } from "../server/rateLimit.js";
import { CONTENT_SECURITY_POLICY, isAllowedOrigin } from "../server/security.js";
import { createTurnstileVerifier } from "../server/turnstile.js";
import { CONTACT_SUBJECTS, formatWhatsapp, validateContact } from "../shared/contact.js";

const ORIGIN = "https://borgonove.com";
const MAIL = { from: "contato@borgonove.com", to: "contato@borgonove.com" };

const VALID = Object.freeze({
  nome: "Ana Souza",
  email: "ana@example.com",
  assunto: "projeto-orcamento",
  mensagem: "Olá, gostaria de um orçamento.",
  whatsapp: "11912345678",
  empresa: "Escola Exemplo",
  consentimento: true,
  website: "",
  pagina: "/contato",
  idioma: "pt",
  turnstileToken: "token-ok",
});

function createHarness({ captcha = async () => ({ ok: true }), sendMail, rateLimit, requestRateLimit } = {}) {
  const sent = [];
  const logs = [];
  const captchaCalls = [];
  const mailer = {
    async sendMail(message) {
      if (sendMail) return sendMail(message);
      sent.push(message);
      return { messageId: "1" };
    },
  };
  const appPromise = buildApp({
    mailer,
    mail: MAIL,
    verifyCaptcha: async (token, ip) => {
      captchaCalls.push({ token, ip });
      return captcha(token, ip);
    },
    rateLimit: rateLimit ?? { limit: 100, windowMs: 60_000 },
    requestRateLimit: requestRateLimit ?? { limit: 1000, windowMs: 60_000 },
    logger: { level: "info", stream: { write: (line) => logs.push(line) } },
  });
  return { appPromise, sent, logs, captchaCalls };
}

async function post(app, body, headers = {}) {
  const merged = { origin: ORIGIN, host: "borgonove.com", "content-type": "application/json", ...headers };
  const response = await app.inject({
    method: "POST",
    url: "/api/contact",
    headers: Object.fromEntries(Object.entries(merged).filter(([, value]) => value !== undefined)),
    payload: typeof body === "string" ? body : JSON.stringify(body),
  });
  return { status: response.statusCode, body: response.json(), headers: response.headers };
}

describe("POST /api/contact", () => {
  let harness;
  let app;
  beforeEach(async () => {
    harness = createHarness();
    app = await harness.appPromise;
  });

  test("envio válido responde ok e manda um e-mail", async () => {
    const result = await post(app, VALID);
    assert.equal(result.status, 200);
    assert.deepEqual(result.body, { ok: true });
    assert.equal(harness.sent.length, 1);
    assert.equal(harness.captchaCalls[0].token, "token-ok");
    assert.equal(result.headers["cache-control"], "no-store");
  });

  test("campos opcionais vazios são aceitos", async () => {
    const result = await post(app, { ...VALID, whatsapp: "", empresa: "", pagina: "", idioma: "" });
    assert.equal(result.status, 200);
  });

  for (const field of ["nome", "email", "assunto", "mensagem"]) {
    test(`${field} vazio ou ausente gera CAMPOS_OBRIGATORIOS`, async () => {
      for (const value of ["", "   ", undefined]) {
        const body = { ...VALID, [field]: value };
        const result = await post(app, body);
        assert.equal(result.status, 400);
        assert.deepEqual(result.body, { ok: false, error: "CAMPOS_OBRIGATORIOS" });
      }
    });
  }

  test("corpo vazio, inválido ou com tipos errados não envia", async () => {
    assert.equal((await post(app, {})).body.error, "CAMPOS_OBRIGATORIOS");
    assert.equal((await post(app, "{nao é json")).status, 400);
    assert.equal((await post(app, { ...VALID, nome: 123, email: ["a@b.co"] })).body.error, "CAMPOS_OBRIGATORIOS");
    assert.equal(harness.sent.length, 0);
  });

  test("e-mail inválido gera EMAIL_INVALIDO", async () => {
    for (const email of ["ana", "ana@", "ana@example", "ana @example.com", `${"a".repeat(250)}@example.com`]) {
      const result = await post(app, { ...VALID, email });
      assert.equal(result.body.error, "EMAIL_INVALIDO", email);
    }
  });

  test("todos os assuntos da lista são aceitos e os demais recusados", async () => {
    for (const assunto of CONTACT_SUBJECTS) {
      assert.equal((await post(app, { ...VALID, assunto })).status, 200, assunto);
    }
    for (const assunto of ["orcamento", "Parceria", "outro-assunto", "<script>"]) {
      const result = await post(app, { ...VALID, assunto });
      assert.equal(result.status, 400);
      assert.equal(result.body.error, "ASSUNTO_INVALIDO", assunto);
    }
  });

  test("mensagem com até 2000 caracteres passa e acima disso gera MENSAGEM_LONGA", async () => {
    assert.equal((await post(app, { ...VALID, mensagem: "a".repeat(2000) })).status, 200);
    assert.equal((await post(app, { ...VALID, mensagem: "😀".repeat(2000) })).status, 200);
    const result = await post(app, { ...VALID, mensagem: "a".repeat(2001) });
    assert.equal(result.body.error, "MENSAGEM_LONGA");
  });

  test("WhatsApp aceita 10 a 13 dígitos ou vazio", async () => {
    for (const whatsapp of ["", "1132345678", "11912345678", "5511912345678"]) {
      assert.equal((await post(app, { ...VALID, whatsapp })).status, 200, whatsapp);
    }
    for (const whatsapp of ["123456789", "55119123456789", "(11) 91234-5678", "+5511912345678", "11 91234 5678", "abc"]) {
      const result = await post(app, { ...VALID, whatsapp });
      assert.equal(result.body.error, "WHATSAPP_INVALIDO", whatsapp);
    }
  });

  test("empresa com mais de 100 caracteres e nome com mais de 120 são recusados", async () => {
    assert.equal((await post(app, { ...VALID, empresa: "x".repeat(100) })).status, 200);
    assert.equal((await post(app, { ...VALID, empresa: "x".repeat(101) })).body.error, "CAMPO_INVALIDO");
    assert.equal((await post(app, { ...VALID, nome: "x".repeat(121) })).body.error, "CAMPO_INVALIDO");
  });

  test("consentimento precisa ser exatamente true", async () => {
    for (const consentimento of [false, "true", 1, undefined, null]) {
      const result = await post(app, { ...VALID, consentimento });
      assert.equal(result.status, 400);
      assert.equal(result.body.error, "CONSENTIMENTO_OBRIGATORIO", String(consentimento));
    }
  });

  test("página e idioma forjados são recusados", async () => {
    assert.equal((await post(app, { ...VALID, pagina: "https://evil.example" })).body.error, "CAMPO_INVALIDO");
    assert.equal((await post(app, { ...VALID, idioma: "es" })).body.error, "CAMPO_INVALIDO");
  });

  test("honeypot preenchido finge sucesso sem enviar nem consultar o captcha", async () => {
    const result = await post(app, { ...VALID, website: "https://spam.example" });
    assert.equal(result.status, 200);
    assert.deepEqual(result.body, { ok: true });
    assert.equal(harness.sent.length, 0);
    assert.equal(harness.captchaCalls.length, 0);
  });

  test("quebras de linha em nome, e-mail, empresa e assunto não injetam cabeçalhos", async () => {
    const result = await post(app, {
      ...VALID,
      nome: "Ana\r\nBcc: vitima@example.com",
      empresa: "Empresa\nX-Spam: sim",
      assunto: "parceria\r\n",
    });
    assert.equal(result.status, 200);
    const message = harness.sent[0];
    for (const value of [message.subject, message.replyTo.name, message.replyTo.address]) {
      assert.doesNotMatch(value, /[\r\n]/);
    }
    assert.equal(message.replyTo.name, "Ana Bcc: vitima@example.com");
    assert.match(message.text, /Empresa\/Instituição: Empresa X-Spam: sim\n/);

    const injected = await post(app, { ...VALID, email: "ana@example.com\r\nBcc: vitima@example.com" });
    assert.equal(injected.body.error, "EMAIL_INVALIDO");
  });

  test("captcha inválido gera CAPTCHA_INVALIDO e não envia", async () => {
    harness = createHarness({ captcha: async () => ({ ok: false }) });
    app = await harness.appPromise;
    const result = await post(app, VALID);
    assert.equal(result.status, 403);
    assert.equal(result.body.error, "CAPTCHA_INVALIDO");
    assert.equal(harness.sent.length, 0);
  });

  test("Turnstile fora do ar responde 503 com CAPTCHA_INVALIDO", async () => {
    harness = createHarness({ captcha: async () => ({ ok: false, unavailable: true }) });
    app = await harness.appPromise;
    const result = await post(app, VALID);
    assert.equal(result.status, 503);
    assert.equal(result.body.error, "CAPTCHA_INVALIDO");
  });

  test("falha no SMTP gera ERRO_ENVIO sem registrar dados pessoais", async () => {
    harness = createHarness({
      sendMail: async () => {
        const error = new Error("Invalid login: 535 5.7.8 Authentication failed");
        error.code = "EAUTH";
        error.responseCode = 535;
        throw error;
      },
    });
    app = await harness.appPromise;
    const result = await post(app, VALID);
    assert.equal(result.status, 502);
    assert.deepEqual(result.body, { ok: false, error: "ERRO_ENVIO" });

    const logs = harness.logs.join("\n");
    assert.match(logs, /EAUTH/);
    for (const personal of [VALID.nome, VALID.email, VALID.whatsapp, VALID.empresa, VALID.mensagem, "Ana"]) {
      assert.equal(logs.includes(personal), false, `log contém ${personal}`);
    }
  });

  test("nenhuma requisição registra dados pessoais no log", async () => {
    await post(app, VALID);
    await post(app, { ...VALID, email: "invalido" });
    const logs = harness.logs.join("\n");
    for (const personal of [VALID.nome, VALID.email, VALID.mensagem, "invalido"]) {
      assert.equal(logs.includes(personal), false, `log contém ${personal}`);
    }
  });

  test("Origin ou Referer de outro site é recusado com ORIGEM_INVALIDA", async () => {
    const foreign = await post(app, VALID, { origin: "https://evil.example" });
    assert.equal(foreign.status, 403);
    assert.equal(foreign.body.error, "ORIGEM_INVALIDA");

    const noOrigin = await post(app, VALID, { origin: undefined });
    assert.equal(noOrigin.body.error, "ORIGEM_INVALIDA");

    const referer = await post(app, VALID, { origin: undefined, referer: `${ORIGIN}/contato` });
    assert.equal(referer.status, 200);
    assert.equal(harness.sent.length, 1);
  });

  test("rate limit: o 6º envio em 15 minutos do mesmo IP gera MUITAS_TENTATIVAS", async () => {
    harness = createHarness({ rateLimit: { limit: 5, windowMs: 15 * 60 * 1000 } });
    app = await harness.appPromise;
    for (let index = 0; index < 5; index += 1) {
      assert.equal((await post(app, VALID)).status, 200);
    }
    const blocked = await post(app, VALID);
    assert.equal(blocked.status, 429);
    assert.deepEqual(blocked.body, { ok: false, error: "MUITAS_TENTATIVAS" });
    assert.equal(harness.sent.length, 5);

    const otherIp = await post(app, VALID, { "x-forwarded-for": "203.0.113.9" });
    assert.equal(otherIp.status, 200);
  });

  test("limite geral: a 31ª requisição em 15 minutos é bloqueada, mesmo inválida ou malformada", async () => {
    harness = createHarness({ requestRateLimit: { limit: 30, windowMs: 15 * 60 * 1000 } });
    app = await harness.appPromise;
    for (let index = 0; index < 10; index += 1) assert.equal((await post(app, {})).status, 400);
    for (let index = 0; index < 10; index += 1) assert.equal((await post(app, "{malformado")).status, 400);
    for (let index = 0; index < 10; index += 1) {
      assert.equal((await post(app, VALID, { origin: "https://evil.example" })).status, 403);
    }
    const blocked = await post(app, VALID);
    assert.equal(blocked.status, 429);
    assert.deepEqual(blocked.body, { ok: false, error: "MUITAS_TENTATIVAS" });
    assert.equal(harness.captchaCalls.length, 0);
    assert.equal(harness.sent.length, 0);

    const otherIp = await post(app, VALID, { "x-forwarded-for": "203.0.113.10" });
    assert.equal(otherIp.status, 200);
  });

  test("requisições inválidas não chegam ao Turnstile", async () => {
    await post(app, { ...VALID, email: "invalido" });
    await post(app, { ...VALID, consentimento: false });
    assert.equal(harness.captchaCalls.length, 0);
  });

  test("rotas de API desconhecidas respondem 404 em JSON", async () => {
    const response = await app.inject({ method: "GET", url: "/api/nao-existe.php" });
    assert.equal(response.statusCode, 404);
    assert.equal(response.json().ok, false);
  });

  test("GET /healthz responde ok", async () => {
    const response = await app.inject({ method: "GET", url: "/healthz" });
    assert.equal(response.statusCode, 200);
    assert.deepEqual(response.json(), { ok: true });
  });

  test("cabeçalhos de segurança liberam o Turnstile na CSP", async () => {
    const response = await app.inject({ method: "GET", url: "/healthz" });
    const csp = response.headers["content-security-policy"];
    assert.equal(csp, CONTENT_SECURITY_POLICY);
    for (const directive of ["script-src", "frame-src", "connect-src"]) {
      const value = csp.split("; ").find((item) => item.startsWith(directive));
      assert.match(value, /https:\/\/challenges\.cloudflare\.com/, directive);
    }
    assert.equal(response.headers["x-content-type-options"], "nosniff");
  });
});

describe("e-mail gerado", () => {
  test("assunto, remetente, Reply-To e corpo seguem o formato", () => {
    const { data } = validateContact(VALID);
    const message = buildContactEmail(data, MAIL);
    assert.equal(message.subject, "[Projeto ou orçamento] Contato via site - Ana Souza");
    assert.deepEqual(message.from, { name: "Site Borgonove Tech", address: "contato@borgonove.com" });
    assert.equal(message.to, "contato@borgonove.com");
    assert.deepEqual(message.replyTo, { name: "Ana Souza", address: "ana@example.com" });
    assert.deepEqual(message.envelope, { from: "contato@borgonove.com", to: "contato@borgonove.com" });
    assert.equal(
      message.text,
      [
        "Nome: Ana Souza",
        "E-mail: ana@example.com",
        "WhatsApp: (11) 91234-5678",
        "Empresa/Instituição: Escola Exemplo",
        "Assunto: Projeto ou orçamento",
        "Página de origem: /contato",
        "Idioma: pt",
        "",
        "Mensagem:",
        "Olá, gostaria de um orçamento.",
        "",
      ].join("\n"),
    );
  });

  test("mensagem final gerada pelo nodemailer não tem cabeçalhos injetados", async () => {
    const { data } = validateContact({
      ...VALID,
      nome: "Ana\r\nBcc: vitima@example.com",
      empresa: "X\r\nX-Injetado: 1",
    });
    const transport = nodemailer.createTransport({ streamTransport: true, buffer: true, newline: "unix" });
    const info = await transport.sendMail(buildContactEmail(data, MAIL));
    const raw = info.message.toString();
    const [head] = raw.split("\n\n");
    assert.match(head, /^From: Site Borgonove Tech <contato@borgonove\.com>$/m);
    assert.match(head, /^To: contato@borgonove\.com$/m);
    assert.match(head, /^Reply-To: "?Ana Bcc: vitima@example\.com"? <ana@example\.com>$/m);
    assert.doesNotMatch(head, /^Bcc:/im);
    assert.doesNotMatch(raw, /^X-Injetado:/im);
    assert.deepEqual(info.envelope, { from: "contato@borgonove.com", to: ["contato@borgonove.com"] });
  });

  test("campos opcionais vazios aparecem como não informados", () => {
    const { data } = validateContact({ ...VALID, whatsapp: "", empresa: "" });
    const { text } = buildContactEmail(data, MAIL);
    assert.match(text, /^WhatsApp: não informado$/m);
    assert.match(text, /^Empresa\/Instituição: não informada$/m);
  });
});

describe("Turnstile", () => {
  const fakeFetch = (result, calls = []) => async (url, options) => {
    calls.push({ url, body: Object.fromEntries(options.body) });
    if (result instanceof Error) throw result;
    return { ok: true, json: async () => result };
  };

  test("valida o token no siteverify com o segredo e o IP", async () => {
    const calls = [];
    const verify = createTurnstileVerifier({ secret: "s3cr3t", production: true, fetchImpl: fakeFetch({ success: true }, calls) });
    assert.deepEqual(await verify("tok", "203.0.113.1"), { ok: true });
    assert.equal(calls[0].url, "https://challenges.cloudflare.com/turnstile/v0/siteverify");
    assert.deepEqual(calls[0].body, { secret: "s3cr3t", response: "tok", remoteip: "203.0.113.1" });
  });

  test("token recusado, ausente ou falha de rede não passam", async () => {
    const refused = createTurnstileVerifier({ secret: "s", production: true, fetchImpl: fakeFetch({ success: false }) });
    assert.equal((await refused("tok")).ok, false);
    assert.equal((await refused("")).ok, false);
    const offline = createTurnstileVerifier({ secret: "s", production: true, fetchImpl: fakeFetch(new Error("ECONNRESET")) });
    assert.deepEqual(await offline("tok"), { ok: false, unavailable: true });
  });

  test("sem segredo, pula só fora de produção", async () => {
    const quiet = { warn() {}, error() {} };
    assert.equal((await createTurnstileVerifier({ secret: "", production: false, logger: quiet })("")).ok, true);
    assert.equal((await createTurnstileVerifier({ secret: "", production: true, logger: quiet })("tok")).ok, false);
  });
});

describe("apoio", () => {
  test("máscara de WhatsApp brasileira", () => {
    assert.equal(formatWhatsapp(""), "");
    assert.equal(formatWhatsapp("1"), "(1");
    assert.equal(formatWhatsapp("119"), "(11) 9");
    assert.equal(formatWhatsapp("1132345678"), "(11) 3234-5678");
    assert.equal(formatWhatsapp("11912345678"), "(11) 91234-5678");
    assert.equal(formatWhatsapp("5511912345678"), "+55 (11) 91234-5678");
    assert.equal(formatWhatsapp("(11) 9abc1234-5678"), "(11) 91234-5678");
  });

  test("rate limiter reabre depois da janela", () => {
    let now = 0;
    const limiter = createRateLimiter({ limit: 2, windowMs: 1000, now: () => now });
    assert.equal(limiter.hit("ip"), true);
    assert.equal(limiter.hit("ip"), true);
    assert.equal(limiter.hit("ip"), false);
    now = 1001;
    assert.equal(limiter.hit("ip"), true);
  });

  test("checagem de origem aceita o próprio host e origens configuradas", () => {
    assert.equal(isAllowedOrigin({ origin: "https://borgonove.com", host: "borgonove.com" }), true);
    assert.equal(isAllowedOrigin({ origin: "https://www.borgonove.com", host: "borgonove.com" }), false);
    assert.equal(
      isAllowedOrigin({ origin: "https://www.borgonove.com", host: "borgonove.com" }, { allowedOrigins: ["https://www.borgonove.com"] }),
      true,
    );
    assert.equal(isAllowedOrigin({ referer: "not a url", host: "borgonove.com" }), false);
  });

  test("configuração: 465 usa SMTPS e 587 usa STARTTLS", () => {
    assert.equal(readConfig({ SMTP_PORT: "465" }).smtp.secure, true);
    assert.equal(readConfig({ SMTP_PORT: "587" }).smtp.secure, false);
    assert.equal(readConfig({}).smtp.host, "mail.borgonove.com");
    assert.equal(readConfig({}).mail.to, "contato@borgonove.com");
    assert.equal(readConfig({}).trustProxy, "loopback,linklocal,uniquelocal");
    assert.equal(readConfig({ TRUST_PROXY: "false" }).trustProxy, false);
    assert.equal(readConfig({ TRUST_PROXY: "10.0.1.5" }).trustProxy, "10.0.1.5");
  });
});

describe("arquivos estáticos e SPA", () => {
  const distDir = fs.mkdtempSync(path.join(os.tmpdir(), "borgonove-dist-"));
  fs.mkdirSync(path.join(distDir, "assets"));
  fs.mkdirSync(path.join(distDir, "_routes", "disciplinas"), { recursive: true });
  fs.mkdirSync(path.join(distDir, "api"));
  fs.writeFileSync(path.join(distDir, "index.html"), "<title>Home</title>");
  fs.writeFileSync(path.join(distDir, "_routes", "disciplinas.html"), "<title>Disciplinas</title>");
  fs.writeFileSync(path.join(distDir, "assets", "app-abc123.js"), "console.log(1)");
  fs.writeFileSync(path.join(distDir, "api", "contact.php"), "<?php secret");
  fs.writeFileSync(path.join(distDir, ".htaccess"), "deny");
  after(() => fs.rmSync(distDir, { recursive: true, force: true }));

  test("datasets vêm da pasta configurada (volume)", async () => {
    const datasetsDir = fs.mkdtempSync(path.join(os.tmpdir(), "borgonove-datasets-"));
    fs.mkdirSync(path.join(datasetsDir, "python-pandas"));
    fs.writeFileSync(path.join(datasetsDir, "python-pandas", "vendas.csv"), "id,valor\n1,10\n");
    try {
      const app = await buildApp({ distDir, datasetsDir, mailer: {}, mail: MAIL, verifyCaptcha: async () => ({ ok: true }), logger: false });
      const csv = await app.inject({ method: "GET", url: "/datasets/python-pandas/vendas.csv" });
      assert.equal(csv.statusCode, 200);
      assert.equal(csv.body, "id,valor\n1,10\n");
      assert.match(csv.headers["content-type"], /text\/csv/);
      assert.equal(csv.headers["cache-control"], "public, max-age=86400");
      assert.equal((await app.inject({ method: "GET", url: "/datasets/python-pandas/nao-existe.csv" })).statusCode, 404);
      for (const url of ["/datasets/%2e%2e/%2e%2e/package.json", "/datasets/..%2f..%2fpackage.json"]) {
        const response = await app.inject({ method: "GET", url });
        assert.notEqual(response.statusCode, 200, url);
        assert.doesNotMatch(response.body, /"name"/, url);
      }
    } finally {
      fs.rmSync(datasetsDir, { recursive: true, force: true });
    }
  });

  test("serve o SPA, as rotas com head próprio e o cache certo", async () => {
    const app = await buildApp({ distDir, mailer: {}, mail: MAIL, verifyCaptcha: async () => ({ ok: true }), logger: false });
    const get = (url) => app.inject({ method: "GET", url });

    const home = await get("/");
    assert.equal(home.statusCode, 200);
    assert.match(home.body, /Home/);
    assert.equal(home.headers["cache-control"], "no-cache");

    const route = await get("/disciplinas/");
    assert.match(route.body, /Disciplinas/);

    const unknown = await get("/rota/qualquer");
    assert.equal(unknown.statusCode, 200);
    assert.match(unknown.body, /Home/);

    const asset = await get("/assets/app-abc123.js");
    assert.equal(asset.headers["cache-control"], "public, max-age=31536000, immutable");

    assert.equal((await get("/assets/nao-existe.js")).statusCode, 404);
    assert.equal((await get("/api/contact.php")).statusCode, 404);
    assert.equal((await get("/_routes/disciplinas.html")).statusCode, 404);
    assert.notEqual((await get("/.htaccess")).statusCode, 200);
    assert.notEqual((await get("/../package.json")).statusCode, 200);
  });
});
