// Contact form rules shared by the browser form (src/components/ContactForm.jsx)
// and the API (server/contact.js), so both sides validate exactly the same way.
// Plain JavaScript with no dependencies: it runs in Vite and in Node.

export const CONTACT_SUBJECTS = [
  "aulas-materiais",
  "projeto-orcamento",
  "parceria",
  "duvida-aluno",
  "outro",
];

// Labels used in the e-mail sent to the site owner (always Portuguese).
// The form shows the translated labels from the i18n files.
export const CONTACT_SUBJECT_LABELS = {
  "aulas-materiais": "Aulas e materiais",
  "projeto-orcamento": "Projeto ou orçamento",
  parceria: "Parceria",
  "duvida-aluno": "Dúvida de aluno",
  outro: "Outro",
};

export const CONTACT_LANGUAGES = ["pt", "en"];

export const LIMITS = {
  name: 120,
  email: 254,
  company: 100,
  message: 2000,
  page: 200,
  whatsappMin: 10,
  whatsappMax: 13,
};

// Field order: used to report the first error and to focus the first invalid
// field in the form.
export const FIELD_ORDER = ["nome", "email", "assunto", "whatsapp", "empresa", "mensagem", "consentimento"];

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Length in characters (code points), the same in the counter and in the API. */
export function characterCount(value) {
  return [...String(value ?? "")].length;
}

/** Removes line breaks, which could inject e-mail headers. */
export function stripLineBreaks(value, replacement = " ") {
  return String(value ?? "").replace(/[\r\n\u2028\u2029]+/g, replacement);
}

export function onlyDigits(value) {
  return String(value ?? "").replace(/\D+/g, "");
}

/**
 * Brazilian phone mask: (11) 91234-5678, (11) 1234-5678 or, with country
 * code, +55 (11) 91234-5678. Accepts partial input while the user types.
 */
export function formatWhatsapp(value) {
  const digits = onlyDigits(value).slice(0, LIMITS.whatsappMax);
  if (!digits) return "";

  let country = "";
  let rest = digits;
  if (digits.length > 11) {
    country = digits.slice(0, digits.length - 11);
    rest = digits.slice(-11);
  }

  const area = rest.slice(0, 2);
  const number = rest.slice(2);
  let formatted = area.length < 2 ? `(${area}` : `(${area})`;
  if (number) {
    const split = number.length > 8 ? 5 : 4;
    formatted += ` ${number.slice(0, split)}`;
    if (number.length > split) formatted += `-${number.slice(split)}`;
  }
  return country ? `+${country} ${formatted}` : formatted;
}

/**
 * Validates and normalizes a contact submission.
 * Returns { data, errors }: errors maps each invalid field to an error code
 * (the same codes the API answers with).
 */
export function validateContact(input = {}) {
  const raw = input && typeof input === "object" ? input : {};
  const text = (value) => (typeof value === "string" ? value : "");

  const data = {
    nome: stripLineBreaks(text(raw.nome)).replace(/\s+/g, " ").trim(),
    email: stripLineBreaks(text(raw.email), "").trim(),
    assunto: stripLineBreaks(text(raw.assunto), "").trim(),
    mensagem: text(raw.mensagem).replace(/\r\n?/g, "\n").trim(),
    whatsapp: text(raw.whatsapp).trim(),
    empresa: stripLineBreaks(text(raw.empresa)).replace(/\s+/g, " ").trim(),
    consentimento: raw.consentimento === true,
    pagina: stripLineBreaks(text(raw.pagina), "").trim(),
    idioma: text(raw.idioma).trim(),
  };

  const errors = {};

  if (!data.nome) errors.nome = "CAMPOS_OBRIGATORIOS";
  else if (characterCount(data.nome) > LIMITS.name) errors.nome = "CAMPO_INVALIDO";

  if (!data.email) errors.email = "CAMPOS_OBRIGATORIOS";
  else if (data.email.length > LIMITS.email || !EMAIL_PATTERN.test(data.email)) errors.email = "EMAIL_INVALIDO";

  if (!data.assunto) errors.assunto = "CAMPOS_OBRIGATORIOS";
  else if (!CONTACT_SUBJECTS.includes(data.assunto)) errors.assunto = "ASSUNTO_INVALIDO";

  if (data.whatsapp) {
    const length = data.whatsapp.length;
    if (!/^\d+$/.test(data.whatsapp) || length < LIMITS.whatsappMin || length > LIMITS.whatsappMax) {
      errors.whatsapp = "WHATSAPP_INVALIDO";
    }
  }

  if (characterCount(data.empresa) > LIMITS.company) errors.empresa = "CAMPO_INVALIDO";

  if (!data.mensagem) errors.mensagem = "CAMPOS_OBRIGATORIOS";
  else if (characterCount(data.mensagem) > LIMITS.message) errors.mensagem = "MENSAGEM_LONGA";

  if (!data.consentimento) errors.consentimento = "CONSENTIMENTO_OBRIGATORIO";

  // Filled automatically by the form; a bad value means a forged request.
  if (data.pagina && (!data.pagina.startsWith("/") || data.pagina.length > LIMITS.page)) {
    errors.pagina = "CAMPO_INVALIDO";
  }
  if (data.idioma && !CONTACT_LANGUAGES.includes(data.idioma)) errors.idioma = "CAMPO_INVALIDO";

  return { data, errors };
}

/** First error code by field order, so the API answers with the most relevant one. */
export function firstErrorCode(errors) {
  const codes = Object.values(errors);
  if (codes.includes("CAMPOS_OBRIGATORIOS")) return "CAMPOS_OBRIGATORIOS";
  for (const field of [...FIELD_ORDER, "pagina", "idioma"]) {
    if (errors[field]) return errors[field];
  }
  return codes[0] ?? null;
}
