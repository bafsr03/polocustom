// Partner workshops and operators: applications, certification and portal sign-in. Server-only.
import { cookies } from "next/headers";
import { TECHNIQUES, type TechniqueId } from "./catalog";
import { all, get, put, update } from "./db";
import { ownerEmail, sendMail } from "./mail";
import { escapeHtml } from "./orders";
import { checkKey, hashKey, newAccessKey, randomCode, sign, unsign } from "./session";
import { GARMENTS, PARTNER_KIND, type Partner, type PartnerKind, type PartnerStatus } from "./types";

export const PARTNER_COOKIE = "pc_partner";

export const listPartners = () => all<Partner>("partners");
export const getPartner = (id: string) => get<Partner>("partners", id);
const now = () => new Date().toISOString();

export type ApplyState = { ok?: { code: string; business: string }; errors?: Record<string, string>; error?: string; values?: Record<string, string> };

const str = (f: FormData, k: string, max = 200) => String(f.get(k) ?? "").trim().slice(0, max);

export async function applyPartner(f: FormData): Promise<ApplyState> {
  const kind = str(f, "kind") as PartnerKind;
  const techniques = f.getAll("techniques").map(String).filter((t): t is TechniqueId => t in TECHNIQUES);
  const garments = f.getAll("garments").map(String).filter((g) => (GARMENTS as readonly string[]).includes(g));
  const values = {
    kind,
    business: str(f, "business", 100),
    contact: str(f, "contact", 80),
    phone: str(f, "phone", 20),
    email: str(f, "email", 120),
    ruc: str(f, "ruc", 11),
    district: str(f, "district", 60),
    address: str(f, "address", 160),
    capacityWeek: str(f, "capacityWeek", 6),
    minOrder: str(f, "minOrder", 6),
    machines: str(f, "machines", 600),
    years: str(f, "years", 3),
    portfolio: str(f, "portfolio", 200),
    about: str(f, "about", 800),
    payout: str(f, "payout", 120),
  };

  const errors: Record<string, string> = {};
  if (!(kind in PARTNER_KIND)) errors.kind = "Elige qué tipo de partner eres.";
  if (values.business.length < 2) errors.business = "El nombre de tu taller o negocio.";
  if (values.contact.length < 3) errors.contact = "¿Con quién hablamos?";
  if (values.phone.replace(/\D/g, "").length < 9) errors.phone = "Un WhatsApp de 9 dígitos.";
  if (values.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email)) errors.email = "Revisa el correo.";
  if (values.ruc && !/^\d{11}$/.test(values.ruc)) errors.ruc = "El RUC tiene 11 dígitos.";
  if (values.district.length < 2) errors.district = "¿Dónde está tu taller?";
  if (PARTNER_KIND[kind]?.producer && !techniques.length && kind !== "taller") errors.techniques = "Marca al menos una técnica.";
  const capacity = parseInt(values.capacityWeek, 10);
  if (!(capacity > 0)) errors.capacityWeek = "Aproximado de prendas por semana.";
  if (f.get("terms") !== "on") errors.terms = "Necesitamos tu autorización para contactarte.";
  if (Object.keys(errors).length) return { errors, values };

  const partners = await listPartners();
  const digits = values.phone.replace(/\D/g, "").slice(-9);
  if (partners.some((p) => p.phone.replace(/\D/g, "").slice(-9) === digits && p.status !== "rechazado")) {
    return { error: "Ya tenemos una postulación con ese WhatsApp. Te escribiremos pronto.", values };
  }

  let code = "";
  do code = `TAL-${randomCode(4)}`;
  while (partners.some((p) => p.code === code));

  const at = now();
  const partner: Partner = {
    id: code,
    code,
    createdAt: at,
    kind,
    business: values.business,
    contact: values.contact,
    phone: values.phone,
    email: values.email || undefined,
    ruc: values.ruc || undefined,
    district: values.district,
    address: values.address || undefined,
    techniques,
    garments,
    capacityWeek: capacity,
    minOrder: Math.max(1, parseInt(values.minOrder, 10) || 1),
    machines: values.machines || undefined,
    years: parseInt(values.years, 10) || undefined,
    portfolio: values.portfolio || undefined,
    about: values.about || undefined,
    payout: values.payout || undefined,
    status: "postulado",
    accepting: false,
    history: [{ at, status: "postulado" }],
  };
  await put("partners", partner.id, partner);

  const to = ownerEmail();
  if (to) {
    const text = [
      `Nueva postulación ${partner.code}: ${partner.business}`,
      `${PARTNER_KIND[kind].name} · ${partner.district} · ${partner.capacityWeek} prendas/semana`,
      `${partner.contact}, ${partner.phone}`,
    ].join("\n");
    void sendMail({ to, subject: `Nuevo partner: ${partner.business}`, text, html: text.split("\n").map((l) => `<p>${escapeHtml(l)}</p>`).join("") });
  }
  return { ok: { code: partner.code, business: partner.business } };
}

export async function setPartnerStatus(id: string, status: PartnerStatus, note?: string) {
  return update<Partner>("partners", id, (p) => {
    p.status = status;
    if (status !== "certificado") p.accepting = false;
    p.history.push({ at: now(), status, note });
  });
}

/** Certifies a partner and issues a new portal key. The key is returned once and only its hash is kept. */
export async function certifyPartner(id: string, note?: string): Promise<{ partner: Partner; key: string } | null> {
  const key = newAccessKey();
  const partner = await update<Partner>("partners", id, (p) => {
    if (p.status !== "certificado") p.history.push({ at: now(), status: "certificado", note });
    p.status = "certificado";
    p.accepting = true;
    p.keyHash = hashKey(key);
  });
  return partner ? { partner, key } : null;
}

export async function updatePartner(id: string, patch: Partial<Pick<Partner, "accepting" | "rating" | "notes" | "capacityWeek" | "minOrder" | "payout">>) {
  return update<Partner>("partners", id, (p) => {
    Object.assign(p, patch);
  });
}

export async function partnerSignIn(code: string, key: string): Promise<Partner | null> {
  const id = code.toUpperCase().replace(/\s+/g, "");
  const partner = await getPartner(id.startsWith("TAL-") ? id : `TAL-${id}`);
  if (!partner || partner.status !== "certificado" || !checkKey(key, partner.keyHash)) return null;
  (await cookies()).set(PARTNER_COOKIE, sign(partner.id), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
  return partner;
}

/** The signed-in partner, if their certification is still active. */
export async function currentPartner(): Promise<Partner | null> {
  const id = unsign((await cookies()).get(PARTNER_COOKIE)?.value);
  if (!id) return null;
  const p = await getPartner(id);
  return p && (p.status === "certificado" || p.status === "pausado") ? p : null;
}
