import "server-only";
import nodemailer from "nodemailer";
import es from "../../../messages/es.json";
import type { ContactInput } from "./schema";

/**
 * Sends a contact request through the business mailbox's SMTP server (Hostinger).
 * Everything is read from server-only environment variables at request time, so changing them
 * in the hosting panel needs a restart, not a rebuild. Nothing here ever reaches the browser.
 */

type SmtpConfig = { host: string; port: number; secure: boolean; user: string; password: string; to: string };

/** The SMTP settings, or null while any required one is missing (the form then reports "unavailable"). */
export function smtpConfig(): SmtpConfig | null {
  const env = process.env;
  const host = env.SMTP_HOST?.trim();
  const user = env.SMTP_USER?.trim();
  const password = env.SMTP_PASSWORD;
  const port = Number(env.SMTP_PORT?.trim() || 465);
  if (!host || !user || !password || !Number.isInteger(port) || port <= 0) return null;
  const secure = (env.SMTP_SECURE?.trim() || (port === 465 ? "true" : "false")).toLowerCase() === "true";
  const to = env.CONTACT_TO_EMAIL?.trim() || user;
  return { host, port, secure, user, password, to };
}

/** Text made safe for HTML: every character that could open markup or an attribute is escaped. */
const escapeHtml = (value: string) => value
  .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
  .replace(/"/g, "&quot;").replace(/'/g, "&#39;");

/** Bolivia's time, where MishiCore works. */
const formatDate = (date: Date) => new Intl.DateTimeFormat("es-BO", {
  dateStyle: "full", timeStyle: "short", timeZone: "America/La_Paz",
}).format(date);

const typeLabel = (type: ContactInput["type"]) => es.Contact.form.types[type];

/* Obsidian Amber, inlined: email clients ignore stylesheets. */
const C = { obsidian: "#0A0A0A", coal: "#141516", graphite: "#2B2E33", amber: "#FFB547", paper: "#E7E7E7", muted: "#9A9EA6" };
const FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";

function row(label: string, value: string) {
  return `<tr>
  <td style="padding:14px 0;border-bottom:1px solid ${C.graphite};width:150px;vertical-align:top;font:600 12px/1.5 ${FONT};color:${C.muted};text-transform:uppercase;letter-spacing:.06em">${label}</td>
  <td style="padding:14px 0;border-bottom:1px solid ${C.graphite};vertical-align:top;font:400 15px/1.55 ${FONT};color:${C.paper}">${value}</td>
</tr>`;
}

export function renderEmail(input: ContactInput, meta: { locale: "es" | "en"; date: Date }) {
  const date = formatDate(meta.date);
  const language = meta.locale === "en" ? "Inglés" : "Español";
  const e = {
    name: escapeHtml(input.name),
    email: escapeHtml(input.email),
    company: input.company ? escapeHtml(input.company) : `<span style="color:${C.muted}">—</span>`,
    type: escapeHtml(typeLabel(input.type)),
    // Escaped first, then line breaks become <br>: the visitor's text can never become markup.
    message: escapeHtml(input.message).replace(/\n/g, "<br>"),
  };

  const html = `<!DOCTYPE html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="dark light"><title>Nueva consulta · MishiCore</title></head>
<body style="margin:0;padding:0;background:${C.obsidian}">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.obsidian};padding:32px 12px">
<tr><td align="center">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:620px;background:${C.coal};border:1px solid ${C.graphite};border-radius:16px;overflow:hidden">
    <tr><td style="height:3px;background:${C.amber};font-size:0;line-height:0">&nbsp;</td></tr>
    <tr><td style="padding:28px 32px 8px">
      <p style="margin:0;font:700 20px/1.2 ${FONT};color:${C.paper};letter-spacing:-.01em">Mishi<span style="color:${C.amber}">Core</span></p>
      <p style="margin:18px 0 0;font:600 12px/1.4 ${FONT};color:${C.amber};text-transform:uppercase;letter-spacing:.1em">Nueva consulta desde la web</p>
      <h1 style="margin:8px 0 0;font:700 24px/1.25 ${FONT};color:${C.paper}">${e.name} · ${e.type}</h1>
    </td></tr>
    <tr><td style="padding:8px 32px 0">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
        ${row("Nombre", e.name)}
        ${row("Correo", `<a href="mailto:${e.email}" style="color:${C.amber};text-decoration:none">${e.email}</a>`)}
        ${row("Empresa", e.company)}
        ${row("Tipo de proyecto", e.type)}
        ${row("Fecha", escapeHtml(date))}
        ${row("Idioma de la web", language)}
      </table>
    </td></tr>
    <tr><td style="padding:24px 32px 8px">
      <p style="margin:0 0 10px;font:600 12px/1.5 ${FONT};color:${C.muted};text-transform:uppercase;letter-spacing:.06em">Mensaje</p>
      <div style="padding:18px 20px;background:${C.obsidian};border:1px solid ${C.graphite};border-left:3px solid ${C.amber};border-radius:10px;font:400 15px/1.65 ${FONT};color:${C.paper};word-break:break-word">${e.message}</div>
    </td></tr>
    <tr><td style="padding:20px 32px 30px">
      <p style="margin:0;font:400 13px/1.6 ${FONT};color:${C.muted}">Responde a este correo para escribir directamente a ${e.name} (${e.email}).</p>
    </td></tr>
  </table>
  <p style="margin:18px 0 0;font:400 12px/1.5 ${FONT};color:${C.muted}">Formulario de contacto · mishicore.com</p>
</td></tr>
</table>
</body></html>`;

  const text = [
    "Nueva consulta desde la web de MishiCore",
    "",
    `Nombre: ${input.name}`,
    `Correo: ${input.email}`,
    `Empresa: ${input.company || "—"}`,
    `Tipo de proyecto: ${typeLabel(input.type)}`,
    `Fecha: ${date}`,
    `Idioma de la web: ${language}`,
    "",
    "Mensaje:",
    input.message,
    "",
    "Responde a este correo para escribir directamente al cliente.",
  ].join("\n");

  return { subject: `Nueva consulta: ${typeLabel(input.type)} · ${input.name}`, html, text };
}

/**
 * Transport limits. Each phase has its own ceiling (DNS, TCP+TLS connection, the server's greeting,
 * then silence on the socket), and the route adds an overall deadline on top (SEND_DEADLINE_MS).
 * Certificates are always verified (rejectUnauthorized) against SMTP_HOST, with TLS 1.2 or newer.
 */
const TRANSPORT = { dnsTimeout: 5_000, connectionTimeout: 8_000, greetingTimeout: 8_000, socketTimeout: 15_000 } as const;
/** The visitor gets an answer within this time, whatever SMTP is doing. */
export const SEND_DEADLINE_MS = 20_000;

/**
 * Starts sending one request and resolves when the SMTP server has accepted it (250 after DATA).
 * Rejects on any SMTP failure; classifySmtpError says whether the email may still have gone out.
 */
export async function sendContactEmail(config: SmtpConfig, input: ContactInput, locale: "es" | "en") {
  const transporter = nodemailer.createTransport({
    host: config.host, port: config.port, secure: config.secure,
    auth: { user: config.user, pass: config.password },
    ...TRANSPORT,
    // On ports 587/25 refuse to continue without TLS.
    requireTLS: !config.secure,
    // The certificate must chain to a trusted authority and name SMTP_HOST (checked by Node's TLS).
    tls: { minVersion: "TLSv1.2", rejectUnauthorized: true },
  });
  const { subject, html, text } = renderEmail(input, { locale, date: new Date() });
  try {
    return await transporter.sendMail({
      // The authenticated mailbox sends; the visitor is only the Reply-To (no spoofed From).
      from: { name: "Web MishiCore", address: config.user },
      to: config.to,
      replyTo: { name: input.name, address: input.email },
      subject, html, text,
      // Nodemailer encodes these values; validation has already rejected line breaks in them.
      disableUrlAccess: true, disableFileAccess: true,
    });
  } finally {
    transporter.close();
  }
}

type SmtpError = { name?: string; code?: string; responseCode?: number; timeoutType?: string; message?: string };

/**
 * After a failed send: "rejected" means the email certainly did not go out (the server refused it
 * with a reply code, or the connection, TLS or login never completed), so the visitor may try again.
 * "uncertain" means the connection was lost or went silent with no final reply: the server may
 * already have queued the email, so the same message is held back as a possible duplicate.
 */
export function classifySmtpError(error: unknown): "rejected" | "uncertain" {
  const { code, responseCode, timeoutType, message } = (error ?? {}) as SmtpError;
  if (typeof responseCode === "number") return "rejected";
  if (code && ["EAUTH", "EDNS", "ETLS", "EENVELOPE", "EMESSAGE", "ECONFIG", "EPROTOCOL", "ESTREAM"].includes(code)) return "rejected";
  if (timeoutType && timeoutType !== "SOCKET_TIMEOUT") return "rejected"; // connect, greeting or TLS upgrade never finished
  if (/certificate|self[-_ ]signed|CERT_|UNABLE_TO_VERIFY|altnames|ECONNREFUSED|ENOTFOUND|EAI_AGAIN/i.test(`${message ?? ""} ${code ?? ""}`)) return "rejected";
  return "uncertain";
}

/** What may be logged about an SMTP failure: its kind and codes, never credentials, addresses or the message. */
export function smtpErrorSummary(error: unknown) {
  const { name, code, responseCode, timeoutType } = (error ?? {}) as SmtpError;
  return [name ?? "Error", code ?? "", responseCode ?? "", timeoutType ?? ""].filter(Boolean).join(" ");
}
