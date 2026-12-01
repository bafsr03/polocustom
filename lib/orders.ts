// Orders: creation, the status machine, payment settlement and routing to partners. Server-only.
import { FITS, SHIPPING, SIZES, TECHNIQUES, type ShipId, type SizeId } from "./catalog";
import { all, get, put, update } from "./db";
import type { Design } from "./design";
import { ownerEmail, sendMail } from "./mail";
import { createPreference, findOrder, isTestSeller, type Payment } from "./mercadopago";
import { addBusinessDays, quote, soles } from "./pricing";
import { randomCode } from "./session";
import { ORDER_STATUS, type Actor, type Customer, type Order, type OrderStatus, type Partner } from "./types";

export const orderCode = () => `PC-${randomCode(6)}`;
const now = () => new Date().toISOString();

export const getOrder = (code: string) => get<Order>("orders", code.toUpperCase());
export const listOrders = () => all<Order>("orders");

export function checkCustomer(c: Partial<Customer>) {
  const errors: Partial<Record<keyof Customer, string>> = {};
  if (!c.name || c.name.trim().length < 3) errors.name = "Escribe tu nombre.";
  if (!c.phone || c.phone.replace(/\D/g, "").length < 9) errors.phone = "Un número de WhatsApp de 9 dígitos.";
  if (c.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c.email)) errors.email = "Revisa el correo.";
  if (!c.district || c.district.trim().length < 2) errors.district = "¿En qué distrito o ciudad?";
  return errors;
}

const clean = (s: unknown, max = 200) => (typeof s === "string" ? s.trim().slice(0, max) : undefined) || undefined;

export async function createOrder(input: {
  design: Design;
  sizes: Partial<Record<SizeId, number>>;
  ship: ShipId;
  method: Order["payment"]["method"];
  customer: Partial<Customer>;
  mockups: Order["mockups"];
}): Promise<{ order: Order } | { error: string }> {
  const sizes = Object.fromEntries(SIZES.map((s) => [s, Math.max(0, Math.min(5000, Math.floor(input.sizes[s] ?? 0)))])) as Record<SizeId, number>;
  const q = quote(input.design, sizes, input.ship);
  if (q.issues.length) return { error: q.issues[0] };

  const c = input.customer;
  const customer: Customer = {
    name: clean(c.name, 80)!,
    phone: clean(c.phone, 20)!,
    email: clean(c.email, 120),
    company: clean(c.company, 80),
    district: clean(c.district, 60)!,
    address: clean(c.address, 160),
    neededBy: clean(c.neededBy, 20),
    notes: clean(c.notes, 600),
  };
  const status: OrderStatus = input.method === "mercadopago" ? "por_pagar" : "cotizacion";
  const at = now();
  const order: Order = {
    code: orderCode(),
    createdAt: at,
    updatedAt: at,
    customer,
    design: input.design,
    mockups: input.mockups,
    sizes,
    ship: input.ship,
    quote: q,
    payment: { method: input.method, status: "pendiente" },
    status,
    timeline: [{ at, status, by: "cliente" }],
  };
  await put("orders", order.code, order);
  void notifyNewOrder(order);
  return { order };
}

/** Who may move an order from which status to which. Admin can also cancel from anywhere. */
const MOVES: Record<Exclude<Actor, "cliente">, Partial<Record<OrderStatus, OrderStatus[]>>> = {
  admin: {
    por_pagar: ["confirmado"],
    cotizacion: ["confirmado"],
    confirmado: ["asignado"],
    asignado: ["confirmado", "en_produccion"],
    en_produccion: ["control_calidad"],
    control_calidad: ["en_produccion", "listo"],
    listo: ["enviado", "entregado"],
    enviado: ["entregado"],
  },
  taller: {
    asignado: ["en_produccion", "confirmado"],
    en_produccion: ["control_calidad"],
  },
  sistema: { por_pagar: ["confirmado"] },
};

export function canMove(by: Exclude<Actor, "cliente">, from: OrderStatus, to: OrderStatus) {
  if (by === "admin" && to === "cancelado") return from !== "entregado" && from !== "cancelado";
  return !!MOVES[by][from]?.includes(to);
}

export async function moveOrder(
  code: string,
  to: OrderStatus,
  by: Exclude<Actor, "cliente">,
  opts: { note?: string; partnerId?: string } = {},
): Promise<Order | null> {
  let moved = false;
  const order = await update<Order>("orders", code, (o) => {
    if (!canMove(by, o.status, to)) return;
    // A workshop can only touch its own jobs.
    if (by === "taller" && o.partnerId !== opts.partnerId) return;
    const at = now();
    if (to === "confirmado" && (o.status === "por_pagar" || o.status === "cotizacion")) {
      o.confirmedAt = at;
      o.payment.status = "pagado";
      o.payment.paidAt ??= at;
    }
    // Declined or taken back: free the job for someone else.
    if (to === "confirmado" && o.status === "asignado") o.partnerId = undefined;
    if (to === "asignado" && opts.partnerId) o.partnerId = opts.partnerId;
    o.status = to;
    o.updatedAt = at;
    o.timeline.push({ at, status: to, by, note: opts.note });
    moved = true;
  });
  return moved ? order : null;
}

export async function assignOrder(code: string, partner: Partner) {
  return moveOrder(code, "asignado", "admin", { partnerId: partner.id, note: `Asignado a ${partner.business} (${partner.code})` });
}

export async function markPartnerPaid(code: string) {
  return update<Order>("orders", code, (o) => {
    o.partnerPaidAt = now();
    o.updatedAt = o.partnerPaidAt;
  });
}

export async function saveOrderNote(code: string, notes: string) {
  return update<Order>("orders", code, (o) => {
    o.notes = notes.slice(0, 2000);
  });
}

/**
 * Confirms an order once Mercado Pago holds an approved payment for it. Safe to call repeatedly.
 * The webhook passes the payment it just read; the order page passes nothing and we search for it.
 */
export async function settle(code: string, known?: Payment): Promise<boolean> {
  const order = await getOrder(code);
  if (!order || order.status !== "por_pagar") return false;
  const payment = known?.status === "approved" ? known : await findOrder(order.code);
  if (!payment || payment.status !== "approved" || payment.external_reference !== order.code) return false;
  if (Math.abs((payment.transaction_amount ?? 0) - order.quote.total) > 0.5) {
    console.error(`Payment ${payment.id} amount ${payment.transaction_amount} doesn't match order ${order.code} total ${order.quote.total}`);
    return false;
  }
  const moved = await moveOrder(order.code, "confirmado", "sistema", { note: `Mercado Pago ${payment.id}` });
  if (moved) {
    await update<Order>("orders", order.code, (o) => {
      o.payment.mpPaymentId = String(payment.id);
    });
    void notifyPaid(moved, String(payment.id));
  }
  return !!moved;
}

/** A paid order whose money went back (refund, chargeback or dispute). Nothing changes on its own: the owner decides. */
export async function flagReversal(payment: Payment) {
  const order = payment.external_reference ? await getOrder(payment.external_reference) : null;
  if (!order || order.payment.mpPaymentId !== String(payment.id)) return;
  const to = ownerEmail();
  const text = `Mercado Pago marcó el pago ${payment.id} del pedido ${order.code} como "${payment.status}" (${payment.status_detail ?? "sin detalle"}). Revisa el pedido antes de seguir produciendo.`;
  console.warn(text);
  if (to) await sendMail({ to, subject: `Atención: pago ${payment.status} en ${order.code}`, text, html: `<p>${escapeHtml(text)}</p>` });
}

/** Due date: production days counted from confirmation. */
export const dueDate = (o: Order) => (o.confirmedAt ? addBusinessDays(new Date(o.confirmedAt), o.quote.leadDays) : null);

const ACTIVE: OrderStatus[] = ["asignado", "en_produccion"];

/** Certified producers who can make this order, least loaded first. */
export function suggestPartners(order: Order, partners: Partner[], orders: Order[]) {
  return partners
    .filter((p) => p.status === "certificado" && p.accepting && p.techniques.includes(order.design.technique))
    .map((p) => {
      const load = orders.filter((o) => o.partnerId === p.id && ACTIVE.includes(o.status)).reduce((n, o) => n + o.quote.qty, 0);
      const free = Math.max(0, p.capacityWeek - load);
      return { partner: p, load, free, fits: free >= order.quote.qty && order.quote.qty >= p.minOrder };
    })
    .sort((a, b) => Number(b.fits) - Number(a.fits) || a.load / a.partner.capacityWeek - b.load / b.partner.capacityWeek || (b.partner.rating ?? 0) - (a.partner.rating ?? 0));
}

export function summary(o: Order) {
  const sizes = SIZES.filter((s) => o.sizes[s]).map((s) => `${o.sizes[s]} ${s}`).join(", ");
  return `${o.quote.qty} polo${o.quote.qty === 1 ? "" : "s"} ${FITS[o.design.fit].name.toLowerCase()} · ${TECHNIQUES[o.design.technique].name} · ${sizes}`;
}

/** Tells the owner the money is in, so the order is ready to assign to a workshop. */
async function notifyPaid(o: Order, paymentId: string) {
  const to = ownerEmail();
  if (!to) return;
  const site = (process.env.SITE_URL ?? "").replace(/\/$/, "");
  const lines = [
    `Pago confirmado: ${o.code} · ${soles(o.quote.total)} (Mercado Pago #${paymentId})`,
    summary(o),
    `${o.customer.name}, ${o.customer.phone}, ${o.customer.district}`,
    "Siguiente paso: asignarlo a un taller.",
    site ? `${site}/admin/pedidos/${o.code}` : "",
  ].filter(Boolean);
  await sendMail({ to, subject: `Pagado ${o.code}: ${soles(o.quote.total)}`, text: lines.join("\n"), html: lines.map((l) => `<p>${escapeHtml(l)}</p>`).join("") });
}

async function notifyNewOrder(o: Order) {
  const to = ownerEmail();
  const site = (process.env.SITE_URL ?? "").replace(/\/$/, "");
  const lines = [
    `Pedido ${o.code} (${ORDER_STATUS[o.status].label})`,
    summary(o),
    `Total ${soles(o.quote.total)} · Taller ${soles(o.quote.payout)} · Margen ${soles(o.quote.margin)}`,
    `${o.customer.name}, ${o.customer.phone}, ${o.customer.district}`,
    site ? `${site}/admin/pedidos/${o.code}` : "",
  ].filter(Boolean);
  if (to) {
    await sendMail({ to, subject: `Nuevo pedido ${o.code}: ${soles(o.quote.total)}`, text: lines.join("\n"), html: lines.map((l) => `<p>${escapeHtml(l)}</p>`).join("") });
  }
  if (o.customer.email) {
    const track = site ? `${site}/pedido/${o.code}` : "";
    const text = [`Hola ${o.customer.name.split(" ")[0]}, recibimos tu pedido ${o.code}.`, summary(o), `Total ${soles(o.quote.total)}`, track && `Síguelo aquí: ${track}`].filter(Boolean).join("\n");
    await sendMail({ to: o.customer.email, subject: `Tu pedido ${o.code} en PoloCustom`, text, html: text.split("\n").map((l) => `<p>${escapeHtml(l)}</p>`).join("") });
  }
}

export const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** Opens a Mercado Pago Checkout Pro preference for an order and returns where to send the buyer. */
export async function checkoutUrl(o: Order, site: string) {
  site = site.replace(/\/$/, "");
  // Mercado Pago rejects local return and notification addresses, so they're only sent once the site is public.
  const isPublic = !!site && !/localhost|127\.0\.0\.1/.test(site);
  const q = o.quote;
  const [first, ...rest] = o.customer.name.split(/\s+/);
  const pref = await createPreference({
    items: [
      { id: o.code, title: `PoloCustom ${o.code}: ${summary(o)}`.slice(0, 250), quantity: 1, currency_id: "PEN", unit_price: q.subtotal },
      ...(q.shipping ? [{ id: "envio", title: SHIPPING[o.ship].name, quantity: 1, currency_id: "PEN", unit_price: q.shipping }] : []),
    ],
    // Test sellers refuse checkouts that carry a real buyer's email, so test mode sends no buyer details.
    ...(!(await isTestSeller()) && {
      payer: { name: first, surname: rest.join(" "), email: o.customer.email, phone: { number: o.customer.phone.replace(/\D/g, "") } },
    }),
    external_reference: o.code,
    statement_descriptor: "POLOCUSTOM",
    ...(isPublic && {
      back_urls: { success: `${site}/pedido/${o.code}`, pending: `${site}/pedido/${o.code}`, failure: `${site}/pedido/${o.code}` },
      auto_return: "approved" as const,
      notification_url: `${site}/api/mp/webhook`,
    }),
    metadata: { order_code: o.code },
  });
  return process.env.MP_SANDBOX === "1" ? pref.sandbox_init_point : pref.init_point;
}
