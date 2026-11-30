// Records shared by the customer flow, the partner portal and the admin.
import type { ShipId, SizeId, TechniqueId } from "./catalog";
import type { Design } from "./design";
import type { Quote } from "./pricing";

export type OrderStatus =
  | "por_pagar"
  | "cotizacion"
  | "confirmado"
  | "asignado"
  | "en_produccion"
  | "control_calidad"
  | "listo"
  | "enviado"
  | "entregado"
  | "cancelado";

export type Tone = "neutral" | "warn" | "info" | "work" | "good" | "bad";

export const ORDER_STATUS: Record<OrderStatus, { label: string; tone: Tone; customer: string }> = {
  por_pagar: { label: "Por pagar", tone: "warn", customer: "Esperando tu pago." },
  cotizacion: { label: "Cotización", tone: "warn", customer: "Te escribimos por WhatsApp para coordinar el pago." },
  confirmado: { label: "Confirmado", tone: "info", customer: "Pago confirmado. Estamos asignando tu pedido a un taller." },
  asignado: { label: "Asignado", tone: "info", customer: "Tu pedido está con un taller certificado." },
  en_produccion: { label: "En producción", tone: "work", customer: "Tus polos se están produciendo en Gamarra." },
  control_calidad: { label: "Control de calidad", tone: "work", customer: "Revisamos cada polo antes de enviarlo." },
  listo: { label: "Listo", tone: "good", customer: "Tu pedido está listo para envío o recojo." },
  enviado: { label: "Enviado", tone: "good", customer: "Tu pedido va en camino." },
  entregado: { label: "Entregado", tone: "good", customer: "Entregado. ¡Gracias por crear con nosotros!" },
  cancelado: { label: "Cancelado", tone: "bad", customer: "Este pedido fue cancelado." },
};

/** The happy path, for progress bars. */
export const ORDER_FLOW: OrderStatus[] = ["confirmado", "asignado", "en_produccion", "control_calidad", "listo", "enviado", "entregado"];

export type Actor = "cliente" | "admin" | "taller" | "sistema";

export type Customer = {
  name: string;
  phone: string;
  email?: string;
  company?: string;
  district: string;
  address?: string;
  neededBy?: string;
  notes?: string;
};

export type Order = {
  code: string;
  createdAt: string;
  updatedAt: string;
  customer: Customer;
  design: Design;
  mockups: { front?: string; back?: string };
  sizes: Record<SizeId, number>;
  ship: ShipId;
  quote: Quote;
  payment: { method: "mercadopago" | "coordinar"; status: "pendiente" | "pagado"; mpPaymentId?: string; paidAt?: string };
  status: OrderStatus;
  partnerId?: string;
  /** When the job was confirmed, which starts the production clock. */
  confirmedAt?: string;
  partnerPaidAt?: string;
  timeline: { at: string; status: OrderStatus; by: Actor; note?: string }[];
  notes?: string;
};

export type PartnerKind = "taller" | "estampado" | "bordado" | "operario" | "logistica";

export const PARTNER_KIND: Record<PartnerKind, { name: string; blurb: string; producer: boolean }> = {
  taller: { name: "Taller de confección", blurb: "Cortas, coses y entregas el polo terminado, con o sin estampado propio.", producer: true },
  estampado: { name: "Estampador", blurb: "DTF, serigrafía o sublimación sobre prendas listas.", producer: true },
  bordado: { name: "Bordador", blurb: "Máquinas de bordado y ponchado de logos.", producer: true },
  operario: { name: "Operario/a independiente", blurb: "Costura, remalle, corte, planchado o acabados.", producer: false },
  logistica: { name: "Operador logístico", blurb: "Recojo en talleres y entregas en Lima o a agencias.", producer: false },
};

export type PartnerStatus = "postulado" | "en_revision" | "muestra" | "certificado" | "pausado" | "rechazado";

export const PARTNER_STATUS: Record<PartnerStatus, { label: string; tone: Tone }> = {
  postulado: { label: "Postulación", tone: "warn" },
  en_revision: { label: "En revisión", tone: "info" },
  muestra: { label: "Muestra de prueba", tone: "work" },
  certificado: { label: "Certificado", tone: "good" },
  pausado: { label: "Pausado", tone: "neutral" },
  rechazado: { label: "No aprobado", tone: "bad" },
};

export const GARMENTS = ["Polos regular", "Polos oversize", "Polos box / cropped", "Poleras y hoodies", "Shorts", "Pantalones / joggers"] as const;

export type Partner = {
  id: string;
  code: string;
  createdAt: string;
  kind: PartnerKind;
  business: string;
  contact: string;
  phone: string;
  email?: string;
  ruc?: string;
  district: string;
  address?: string;
  techniques: TechniqueId[];
  garments: string[];
  capacityWeek: number;
  minOrder: number;
  machines?: string;
  years?: number;
  portfolio?: string;
  about?: string;
  status: PartnerStatus;
  accepting: boolean;
  rating?: number;
  keyHash?: string;
  payout?: string;
  notes?: string;
  history: { at: string; status: PartnerStatus; note?: string }[];
};
