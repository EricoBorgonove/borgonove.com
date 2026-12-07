import { useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Button, Input, Panel, Select, Textarea } from "./ui/Patterns";
import { useSiteTheme } from "../hooks/useSiteTheme";
import { useTurnstile } from "../hooks/useTurnstile";
import {
  CONTACT_SUBJECTS,
  FIELD_ORDER,
  LIMITS,
  characterCount,
  formatWhatsapp,
  onlyDigits,
  validateContact,
} from "../../shared/contact.js";

const API_URL = `${import.meta.env.BASE_URL}api/contact`;
const TURNSTILE_SITE_KEY = import.meta.env.VITE_TURNSTILE_SITE_KEY || "";

const EMPTY_FORM = {
  nome: "",
  email: "",
  assunto: "",
  whatsapp: "",
  empresa: "",
  mensagem: "",
  consentimento: false,
  website: "",
};

// API error code -> message shown above the button.
const STATUS_MESSAGES = {
  CAMPOS_OBRIGATORIOS: "contactForm.errorMap.required",
  EMAIL_INVALIDO: "contactForm.errorMap.invalidEmail",
  MENSAGEM_LONGA: "contactForm.errorMap.longMessage",
  ASSUNTO_INVALIDO: "contactForm.errorMap.invalidSubject",
  WHATSAPP_INVALIDO: "contactForm.errorMap.invalidWhatsapp",
  CONSENTIMENTO_OBRIGATORIO: "contactForm.errorMap.consent",
  CAMPO_INVALIDO: "contactForm.errorMap.invalidField",
  CAPTCHA_INVALIDO: "contactForm.errorMap.captcha",
  MUITAS_TENTATIVAS: "contactForm.errorMap.tooMany",
  ORIGEM_INVALIDA: "contactForm.errorMap.origin",
  ERRO_ENVIO: "contactForm.errorMap.sendFail",
  ERRO_REDE: "contactForm.errorMap.network",
};

// API error code -> the field it points to, when there is one.
const FIELD_BY_CODE = {
  EMAIL_INVALIDO: "email",
  MENSAGEM_LONGA: "mensagem",
  ASSUNTO_INVALIDO: "assunto",
  WHATSAPP_INVALIDO: "whatsapp",
  CONSENTIMENTO_OBRIGATORIO: "consentimento",
};

function fieldErrorKey(field, code) {
  switch (code) {
    case "CAMPOS_OBRIGATORIOS":
      return "contactForm.fieldErrors.required";
    case "EMAIL_INVALIDO":
      return "contactForm.fieldErrors.invalidEmail";
    case "ASSUNTO_INVALIDO":
      return "contactForm.fieldErrors.invalidSubject";
    case "WHATSAPP_INVALIDO":
      return "contactForm.fieldErrors.invalidWhatsapp";
    case "MENSAGEM_LONGA":
      return "contactForm.fieldErrors.longMessage";
    case "CONSENTIMENTO_OBRIGATORIO":
      return "contactForm.fieldErrors.consent";
    case "CAMPO_INVALIDO":
      return field === "empresa" ? "contactForm.fieldErrors.longCompany" : "contactForm.fieldErrors.longName";
    default:
      return "contactForm.fieldErrors.required";
  }
}

function toPayload(values, extra) {
  return {
    nome: values.nome,
    email: values.email,
    assunto: values.assunto,
    whatsapp: onlyDigits(values.whatsapp),
    empresa: values.empresa,
    mensagem: values.mensagem,
    consentimento: values.consentimento,
    website: values.website,
    ...extra,
  };
}

// Only the fields the visitor fills in; page and language are automatic.
function visibleErrors(errors) {
  return Object.fromEntries(Object.entries(errors).filter(([field]) => FIELD_ORDER.includes(field)));
}

const inputClass =
  "w-full bg-slate-900/70 border border-slate-700 rounded-xl px-4 py-3 text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-400 aria-[invalid=true]:border-red-400";
const labelClass = "block text-sm text-slate-300 mb-2";
const errorClass = "mt-2 text-sm text-red-400";
const hintClass = "mt-2 text-xs text-slate-400";

function FieldLabel({ htmlFor, children, optional, optionalText }) {
  return (
    <label htmlFor={htmlFor} className={labelClass}>
      {children}
      {optional ? (
        <span className="text-slate-500"> ({optionalText})</span>
      ) : (
        <span aria-hidden="true" className="text-cyan-300"> *</span>
      )}
    </label>
  );
}

export default function ContactForm() {
  const { t, i18n } = useTranslation();
  const location = useLocation();
  const language = (i18n.resolvedLanguage || i18n.language || "pt").startsWith("en") ? "en" : "pt";
  const siteTheme = useSiteTheme();
  const {
    containerRef: turnstileRef,
    getToken: getTurnstileToken,
    enabled: turnstileEnabled,
  } = useTurnstile({ siteKey: TURNSTILE_SITE_KEY, language, theme: siteTheme });

  const [values, setValues] = useState(EMPTY_FORM);
  const [errors, setErrors] = useState({});
  const [status, setStatus] = useState({ state: "idle", key: "" });
  const fieldRefs = useRef({});
  const sending = status.state === "sending";

  const register = (field) => (element) => {
    fieldRefs.current[field] = element;
  };

  function focusField(field) {
    fieldRefs.current[field]?.focus();
  }

  function updateField(field, value) {
    const next = { ...values, [field]: value };
    setValues(next);
    // Once a field shows an error, re-check it while the visitor fixes it.
    if (errors[field]) {
      const { errors: nextErrors } = validateContact(toPayload(next));
      setErrors((current) => {
        const updated = { ...current };
        if (nextErrors[field]) updated[field] = nextErrors[field];
        else delete updated[field];
        return updated;
      });
    }
  }

  function describedBy(field, ...extra) {
    return [...extra, errors[field] ? `${field}-erro` : null].filter(Boolean).join(" ") || undefined;
  }

  function renderError(field) {
    if (!errors[field]) return null;
    return (
      <p id={`${field}-erro`} className={errorClass}>
        {t(fieldErrorKey(field, errors[field]))}
      </p>
    );
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (sending) return;

    const payload = toPayload(values, { pagina: location.pathname, idioma: language });
    const found = visibleErrors(validateContact(payload).errors);
    if (Object.keys(found).length > 0) {
      setErrors(found);
      setStatus({ state: "error", key: "contactForm.fixErrors" });
      focusField(FIELD_ORDER.find((field) => found[field]));
      return;
    }

    setErrors({});
    setStatus({ state: "sending", key: "contactForm.sending" });

    let turnstileToken = "";
    try {
      turnstileToken = await getTurnstileToken();
    } catch {
      setStatus({ state: "error", key: STATUS_MESSAGES.CAPTCHA_INVALIDO });
      return;
    }

    let response;
    let data = {};
    try {
      response = await fetch(API_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ ...payload, turnstileToken }),
      });
      data = await response.json().catch(() => ({}));
    } catch {
      setStatus({ state: "error", key: STATUS_MESSAGES.ERRO_REDE });
      return;
    }

    if (response.ok && data.ok) {
      setValues(EMPTY_FORM);
      setStatus({ state: "success", key: "contactForm.success" });
      return;
    }

    const code = data.error;
    const field = FIELD_BY_CODE[code];
    if (field) {
      setErrors({ [field]: code });
      focusField(field);
    }
    setStatus({ state: "error", key: STATUS_MESSAGES[code] || "contactForm.errorMap.fallback" });
  }

  const messageLength = characterCount(values.mensagem);
  const optionalText = t("contactForm.optional");

  return (
    <Panel as="form" layout="plain" className="max-w-4xl mx-auto" onSubmit={handleSubmit} noValidate aria-busy={sending}>
      <div className="grid md:grid-cols-2 gap-6">
        <div className="text-left">
          <FieldLabel htmlFor="nome">{t("contactForm.name")}</FieldLabel>
          <Input
            ref={register("nome")}
            id="nome"
            name="nome"
            type="text"
            autoComplete="name"
            required
            maxLength={LIMITS.name}
            value={values.nome}
            onChange={(event) => updateField("nome", event.target.value)}
            aria-invalid={errors.nome ? true : undefined}
            aria-describedby={describedBy("nome")}
            placeholder={t("contactForm.placeholderName")}
            className={inputClass}
          />
          {renderError("nome")}
        </div>

        <div className="text-left">
          <FieldLabel htmlFor="email">{t("contactForm.email")}</FieldLabel>
          <Input
            ref={register("email")}
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            inputMode="email"
            required
            maxLength={LIMITS.email}
            value={values.email}
            onChange={(event) => updateField("email", event.target.value)}
            aria-invalid={errors.email ? true : undefined}
            aria-describedby={describedBy("email")}
            placeholder={t("contactForm.placeholderEmail")}
            className={inputClass}
          />
          {renderError("email")}
        </div>

        <div className="text-left">
          <FieldLabel htmlFor="assunto">{t("contactForm.subject")}</FieldLabel>
          <Select
            ref={register("assunto")}
            id="assunto"
            name="assunto"
            required
            value={values.assunto}
            onChange={(event) => updateField("assunto", event.target.value)}
            aria-invalid={errors.assunto ? true : undefined}
            aria-describedby={describedBy("assunto")}
            className={inputClass}
          >
            <option value="">{t("contactForm.subjectPlaceholder")}</option>
            {CONTACT_SUBJECTS.map((subject) => (
              <option key={subject} value={subject}>
                {t(`contactForm.subjects.${subject}`)}
              </option>
            ))}
          </Select>
          {renderError("assunto")}
        </div>

        <div className="text-left">
          <FieldLabel htmlFor="whatsapp" optional optionalText={optionalText}>
            {t("contactForm.whatsapp")}
          </FieldLabel>
          <Input
            ref={register("whatsapp")}
            id="whatsapp"
            name="whatsapp"
            type="tel"
            autoComplete="tel"
            inputMode="tel"
            value={values.whatsapp}
            onChange={(event) => updateField("whatsapp", formatWhatsapp(event.target.value))}
            aria-invalid={errors.whatsapp ? true : undefined}
            aria-describedby={describedBy("whatsapp", "whatsapp-dica")}
            placeholder={t("contactForm.placeholderWhatsapp")}
            className={inputClass}
          />
          <p id="whatsapp-dica" className={hintClass}>
            {t("contactForm.whatsappHint")}
          </p>
          {renderError("whatsapp")}
        </div>
      </div>

      <div className="mt-6 text-left">
        <FieldLabel htmlFor="empresa" optional optionalText={optionalText}>
          {t("contactForm.company")}
        </FieldLabel>
        <Input
          ref={register("empresa")}
          id="empresa"
          name="empresa"
          type="text"
          autoComplete="organization"
          maxLength={LIMITS.company}
          value={values.empresa}
          onChange={(event) => updateField("empresa", event.target.value)}
          aria-invalid={errors.empresa ? true : undefined}
          aria-describedby={describedBy("empresa")}
          placeholder={t("contactForm.placeholderCompany")}
          className={inputClass}
        />
        {renderError("empresa")}
      </div>

      <div className="mt-6 text-left">
        <FieldLabel htmlFor="mensagem">{t("contactForm.message")}</FieldLabel>
        <Textarea
          ref={register("mensagem")}
          id="mensagem"
          name="mensagem"
          rows="6"
          required
          maxLength={LIMITS.message}
          value={values.mensagem}
          onChange={(event) => updateField("mensagem", event.target.value)}
          aria-invalid={errors.mensagem ? true : undefined}
          aria-describedby={describedBy("mensagem", "mensagem-contador")}
          placeholder={t("contactForm.placeholderMessage")}
          className={inputClass}
        />
        <p
          id="mensagem-contador"
          className={`${hintClass} text-right ${messageLength > LIMITS.message * 0.9 ? "text-amber-300" : ""}`}
        >
          {t("contactForm.messageCounter", { count: messageLength, max: LIMITS.message })}
        </p>
        {renderError("mensagem")}
      </div>

      <div className="mt-6 text-left">
        <div className="flex items-start gap-3">
          <input
            ref={register("consentimento")}
            id="consentimento"
            name="consentimento"
            type="checkbox"
            required
            checked={values.consentimento}
            onChange={(event) => updateField("consentimento", event.target.checked)}
            aria-invalid={errors.consentimento ? true : undefined}
            aria-describedby={describedBy("consentimento")}
            className="mt-1 h-5 w-5 shrink-0 accent-cyan-400"
          />
          <label htmlFor="consentimento" className="text-sm text-slate-300">
            {t("contactForm.consentBefore")}{" "}
            <Link to="/aviso-de-privacidade" target="_blank" rel="noopener" className="text-cyan-300 underline">
              {t("contactForm.consentLink")}
            </Link>
            <span aria-hidden="true" className="text-cyan-300"> *</span>
          </label>
        </div>
        {renderError("consentimento")}
      </div>

      {/* Honeypot: hidden from people, filled in by bots. */}
      <div className="hidden" aria-hidden="true">
        <label htmlFor="website">Website</label>
        <input
          id="website"
          name="website"
          type="text"
          tabIndex={-1}
          autoComplete="off"
          value={values.website}
          onChange={(event) => setValues({ ...values, website: event.target.value })}
        />
      </div>

      {/* Space reserved for the Turnstile widget (300 x 65), so the button
          does not move when it loads. */}
      {turnstileEnabled && (
        <div ref={turnstileRef} data-testid="turnstile" className="mt-6 flex min-h-[65px] justify-center" />
      )}

      <div className="mt-8 flex flex-col items-center gap-3">
        <Button
          variant="custom"
          type="submit"
          disabled={sending}
          className="bg-gradient-to-r from-cyan-400 to-blue-500 px-10 py-4 rounded-xl font-semibold text-slate-900 hover:scale-105 transition disabled:opacity-60 disabled:hover:scale-100"
        >
          {t(sending ? "contactForm.sending" : "contactForm.submit")}
        </Button>
        <p
          role="status"
          aria-live="polite"
          className={`text-sm text-center ${status.state === "error" ? "text-red-400" : "text-emerald-300"}`}
        >
          {status.key ? t(status.key) : ""}
        </p>
      </div>
    </Panel>
  );
}
