import {
  CONTACT_SUBJECT_LABELS,
  firstErrorCode,
  formatWhatsapp,
  validateContact,
} from "../shared/contact.js";

const STATUS_BY_CODE = {
  CAMPOS_OBRIGATORIOS: 400,
  CAMPO_INVALIDO: 400,
  EMAIL_INVALIDO: 400,
  ASSUNTO_INVALIDO: 400,
  WHATSAPP_INVALIDO: 400,
  MENSAGEM_LONGA: 400,
  CONSENTIMENTO_OBRIGATORIO: 400,
  ORIGEM_INVALIDA: 403,
  CAPTCHA_INVALIDO: 403,
  MUITAS_TENTATIVAS: 429,
  ERRO_ENVIO: 502,
};

export class ContactError extends Error {
  constructor(code, status = STATUS_BY_CODE[code] ?? 400) {
    super(code);
    this.code = code;
    this.status = status;
  }
}

/** Builds the e-mail sent to the site owner. Visitor data never goes in From. */
export function buildContactEmail(data, { from, to }) {
  const label = CONTACT_SUBJECT_LABELS[data.assunto];
  const lines = [
    `Nome: ${data.nome}`,
    `E-mail: ${data.email}`,
    `WhatsApp: ${data.whatsapp ? formatWhatsapp(data.whatsapp) : "não informado"}`,
    `Empresa/Instituição: ${data.empresa || "não informada"}`,
    `Assunto: ${label}`,
    `Página de origem: ${data.pagina || "não informada"}`,
    `Idioma: ${data.idioma || "não informado"}`,
    "",
    "Mensagem:",
    data.mensagem,
  ];

  return {
    from: { name: "Site Borgonove Tech", address: from },
    to,
    replyTo: { name: data.nome, address: data.email },
    subject: `[${label}] Contato via site - ${data.nome}`,
    text: `${lines.join("\n")}\n`,
    // Envelope sender stays on our domain (SPF/DMARC alignment).
    envelope: { from, to },
  };
}

/**
 * Handles one contact submission. Throws ContactError with the API error code.
 * Dependencies are injected so tests can replace SMTP and Turnstile.
 */
export async function handleContact(body, { ip, mailer, verifyCaptcha, rateLimiter, mail }) {
  const payload = body && typeof body === "object" ? body : {};

  // Honeypot: bots fill the hidden "website" field. Pretend it worked.
  if (typeof payload.website === "string" && payload.website.trim() !== "") {
    return { delivered: false, reason: "honeypot" };
  }

  const { data, errors } = validateContact(payload);
  const code = firstErrorCode(errors);
  if (code) throw new ContactError(code);

  // Counted only for valid submissions: each one costs a captcha check and an e-mail.
  if (!rateLimiter.hit(ip)) throw new ContactError("MUITAS_TENTATIVAS");

  const captcha = await verifyCaptcha(typeof payload.turnstileToken === "string" ? payload.turnstileToken : "", ip);
  if (!captcha.ok) {
    throw new ContactError("CAPTCHA_INVALIDO", captcha.unavailable ? 503 : 403);
  }

  try {
    await mailer.sendMail(buildContactEmail(data, mail));
  } catch (error) {
    const failure = new ContactError("ERRO_ENVIO");
    failure.cause = error;
    throw failure;
  }

  return { delivered: true };
}
