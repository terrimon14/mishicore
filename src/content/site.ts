/**
 * Structure of the home page. Every visible word lives in messages/es.json and messages/en.json;
 * this file only holds ids and order, shared by both languages.
 */
export const brand = "MishiCore";
export const logo = "/logo.png";

/** Section anchors (the ids stay the same in every language, so switching keeps the section). */
export const sections = [
  { id: "inicio" },
  { id: "nosotros", light: true },
  { id: "servicios" },
  { id: "proyectos" },
  { id: "tecnologias", light: true },
  { id: "contacto" },
] as const;
export type SectionId = (typeof sections)[number]["id"];

/** Service catalogue, in display order. Copy: Services.items.<id>. */
export const serviceIds = ["web", "mobile", "software", "saas", "automation", "integrations", "design", "maintenance"] as const;
export type ServiceId = (typeof serviceIds)[number];

/** Options of the contact form's project type. Copy: Contact.form.types.<id>. */
export const projectTypeIds = [...serviceIds, "other"] as const;

/** Technology domains, in list order. Copy: Technology.items.<id>. */
export const techIds = ["arquitectura", "frontend", "backend", "datos", "infraestructura", "integraciones", "automatizacion"] as const;
export type TechId = (typeof techIds)[number];
