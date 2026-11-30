// Demo data, so the portal and the admin can be shown to a workshop before real orders exist. Server-only.
// Partner portal logins: TAL-DEMO / DEMO-2026 and TAL-BORD / BORD-2026.
import type { SizeId } from "./catalog";
import { get, put } from "./db";
import { emptyDesign, type Design, type Layer } from "./design";
import { quote } from "./pricing";
import { hashKey } from "./session";
import type { Order, OrderStatus, Partner } from "./types";

const ago = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString();

const text = (id: string, t: string, x: number, y: number, w: number, aspect: number, fill: string, font: Layer["font"] = "Anton"): Layer => ({
  id,
  kind: "text",
  text: t,
  font,
  fill,
  x,
  y,
  w,
  aspect,
  rot: 0,
});

function partner(p: Partial<Partner> & Pick<Partner, "code" | "kind" | "business" | "contact" | "phone" | "status">, key?: string): Partner {
  return {
    id: p.code,
    createdAt: ago(20),
    district: "La Victoria",
    techniques: [],
    garments: [],
    capacityWeek: 100,
    minOrder: 1,
    accepting: p.status === "certificado",
    history: [{ at: ago(20), status: "postulado" }, ...(p.status !== "postulado" ? [{ at: ago(12), status: p.status }] : [])],
    keyHash: key ? hashKey(key) : undefined,
    ...p,
  } as Partner;
}

function order(code: string, design: Design, sizes: Record<SizeId, number>, status: OrderStatus, extra: Partial<Order> & { days: number }): Order {
  const q = quote(design, sizes, "lima");
  const at = ago(extra.days);
  const confirmed = !["por_pagar", "cotizacion"].includes(status);
  return {
    code,
    createdAt: at,
    updatedAt: at,
    customer: { name: "Cliente Demo", phone: "999 999 999", district: "Miraflores", address: "Av. Demo 123" },
    design,
    mockups: {},
    sizes,
    ship: "lima",
    quote: q,
    payment: { method: "coordinar", status: confirmed ? "pagado" : "pendiente", paidAt: confirmed ? at : undefined },
    status,
    confirmedAt: confirmed ? at : undefined,
    timeline: [{ at, status, by: "sistema", note: "Pedido de demostración" }],
    ...extra,
  };
}

export async function seedDemo() {
  const partners: Partner[] = [
    partner(
      {
        code: "TAL-DEMO",
        kind: "taller",
        business: "Confecciones Huáscar",
        contact: "Marco Huáscar",
        phone: "999 000 001",
        address: "Jr. Gamarra 1000, Galería Demo, stand 312",
        techniques: ["dtf", "serigrafia"],
        garments: ["Polos regular", "Polos oversize", "Poleras y hoodies"],
        capacityWeek: 300,
        machines: "3 remalladoras, 2 recubridoras, impresora DTF 60 cm, pulpo de serigrafía de 6 colores",
        years: 12,
        status: "certificado",
        rating: 4.7,
        payout: "Yape",
      },
      "DEMO-2026",
    ),
    partner(
      {
        code: "TAL-BORD",
        kind: "bordado",
        business: "Bordados Santa Rosa",
        contact: "Rosa Mamani",
        phone: "999 000 002",
        techniques: ["bordado"],
        capacityWeek: 150,
        minOrder: 6,
        machines: "2 bordadoras Tajima de 12 agujas",
        years: 8,
        status: "certificado",
        rating: 4.5,
      },
      "BORD-2026",
    ),
    partner({ code: "TAL-ESTA", kind: "estampado", business: "Estampados Lucho", contact: "Luis Quispe", phone: "999 000 003", techniques: ["dtf", "sublimacion"], capacityWeek: 400, status: "postulado", machines: "Impresora DTF 60 cm, plancha neumática, calandra de sublimación" }),
    partner({ code: "TAL-OPER", kind: "operario", business: "Remalle y acabados Carmen", contact: "Carmen Rojas", phone: "999 000 004", garments: ["Polos regular", "Polos oversize"], capacityWeek: 250, status: "en_revision" }),
    partner({ code: "TAL-MOTO", kind: "logistica", business: "Moto Express Gamarra", contact: "Jorge Salas", phone: "999 000 005", capacityWeek: 80, status: "postulado", machines: "2 motos, Lima centro, sur y este" }),
  ];

  const d1 = { ...emptyDesign(), fit: "regular" as const, color: "negro", technique: "dtf" as const };
  d1.sides.front = [text("a", "CORRE\nLIMA 10K", 0, 24, 24, 1.2, "#ff5b2e")];
  d1.sides.back = [text("b", "STAFF", 0, 16, 26, 2.2, "#f7f5f0")];

  const d2 = { ...emptyDesign(), fit: "oversize" as const, color: "blanco", technique: "serigrafia" as const, fabric: "heavy" as const, inks: { front: 2, back: 1 } };
  d2.sides.front = [text("a", "SOFTWARE\nDAY 2026", 0, 22, 22, 1.3, "#1f3a6e")];

  const d3 = { ...emptyDesign(), fit: "regular" as const, color: "marino", technique: "bordado" as const };
  d3.sides.front = [text("a", "ACME", 9, 17, 9, 2, "#f7f5f0", "Bricolage")];

  const d4 = { ...emptyDesign(), fit: "oversize" as const, color: "arena", technique: "dtf" as const };
  d4.sides.back = [text("a", "HECHO EN\nGAMARRA", 0, 22, 26, 1.4, "#161513")];

  const d5 = { ...emptyDesign(), fit: "regular" as const, color: "jaspe", technique: "dtf" as const, fabric: "jersey30" as const };
  d5.sides.front = [text("a", "PROMO 2026", 0, 22, 24, 3.4, "#141414")];

  const orders: Order[] = [
    order("PC-DEMO01", d1, { S: 6, M: 12, L: 6 }, "asignado", { days: 1, partnerId: "TAL-DEMO" }),
    order("PC-DEMO02", d2, { S: 15, M: 30, L: 15 }, "en_produccion", { days: 3, partnerId: "TAL-DEMO" }),
    order("PC-DEMO03", d3, { S: 2, M: 6, L: 4 }, "confirmado", { days: 0 }),
    order("PC-DEMO04", d4, { S: 0, M: 1, L: 0 }, "cotizacion", { days: 0 }),
    order("PC-DEMO05", d5, { S: 8, M: 14, L: 8 }, "entregado", { days: 14, partnerId: "TAL-DEMO", partnerPaidAt: ago(9) }),
  ];

  for (const p of partners) if (!(await get("partners", p.id))) await put("partners", p.id, p);
  for (const o of orders) if (!(await get("orders", o.code))) await put("orders", o.code, o);
}
