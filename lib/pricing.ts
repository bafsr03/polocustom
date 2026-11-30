// One quote function for the studio and the order API: the server always re-prices, never trusts the browser.
import {
  colorById,
  FABRICS,
  FITS,
  FREE_SHIPPING_FROM,
  PRINT_CLASS_LABEL,
  printClass,
  SHIPPING,
  SIDE_LABEL,
  SIZES,
  TECHNIQUES,
  TIERS,
  type ShipId,
  type SizeId,
} from "./catalog";
import { printedSides, sideExtent, type Design } from "./design";

export type QuoteLine = { label: string; amount: number; note?: string };

export type Quote = {
  qty: number;
  unit: number;
  /** One-time set-up (screens, digitising). */
  setup: number;
  subtotal: number;
  shipping: number;
  total: number;
  /** What the partner workshop is paid for the job, and what's left for us. */
  payout: number;
  margin: number;
  discountPct: number;
  leadDays: number;
  lines: QuoteLine[];
  /** Anything that stops the order going ahead as configured. */
  issues: string[];
  /** Units to add for the next discount, if there is one. */
  nextTier?: { add: number; pct: number };
};

const r2 = (n: number) => Math.round(n * 100) / 100;

export const totalQty = (sizes: Partial<Record<SizeId, number>>) => SIZES.reduce((n, s) => n + Math.max(0, Math.floor(sizes[s] ?? 0)), 0);

export function quote(design: Design, sizes: Partial<Record<SizeId, number>>, ship: ShipId = "lima"): Quote {
  const fit = FITS[design.fit];
  const fabric = FABRICS[design.fabric];
  const tech = TECHNIQUES[design.technique];
  const qty = totalQty(sizes);
  const tier = [...TIERS].reverse().find((t) => qty >= t.min) ?? TIERS[0];
  const issues: string[] = [];
  const lines: QuoteLine[] = [];

  let unitList = fit.price + fabric.price;
  let unitCost = fit.cost + fabric.cost;
  let setup = 0, setupCost = 0;
  lines.push({ label: `Polo ${fit.name}, ${fabric.name}`, amount: fit.price + fabric.price });

  const sides = printedSides(design);
  if (!sides.length) issues.push("Agrega tu diseño en el frente o la espalda.");
  for (const side of sides) {
    const extent = sideExtent(design.sides[side]);
    const cls = printClass(extent);
    const z = tech.zone[cls];
    let price = z.price, cost = z.cost;
    let note = PRINT_CLASS_LABEL[cls];
    if (tech.perInk) {
      const inks = design.inks[side];
      price += tech.perInk.price * inks;
      cost += tech.perInk.cost * inks;
      note += `, ${inks} ${inks === 1 ? "tinta" : "tintas"}`;
    }
    unitList += price;
    unitCost += cost;
    lines.push({ label: `${tech.name} ${SIDE_LABEL[side].toLowerCase()}`, amount: price, note });
    if (tech.setup) {
      const n = tech.perInk ? design.inks[side] : 1;
      setup += tech.setup.price * n;
      setupCost += tech.setup.cost * n;
    }
    if (tech.maxCm && extent > tech.maxCm + 0.05) {
      issues.push(`${tech.name}: el diseño de ${SIDE_LABEL[side].toLowerCase()} mide ${extent.toFixed(1)} cm, el máximo es ${tech.maxCm} cm.`);
    }
  }

  if (qty < 1) issues.push("Elige al menos una talla.");
  else if (qty < tech.minQty) issues.push(`${tech.name} se produce desde ${tech.minQty} unidades. Llevas ${qty}.`);
  if (design.technique === "sublimacion" && (design.fabric !== "dryfit" || !colorById(design.color).light)) {
    issues.push("Sublimación solo funciona en dry fit de color claro.");
  }

  const unit = r2(unitList * (1 - tier.off));
  const subtotal = r2(unit * qty + setup);
  const payout = r2(unitCost * (1 - tier.costOff) * qty + setupCost);
  const shipping = qty && subtotal < FREE_SHIPPING_FROM ? SHIPPING[ship].price : 0;
  if (setup) lines.push({ label: tech.id === "bordado" ? "Ponchado del bordado (una vez)" : "Mallas de serigrafía (una vez)", amount: setup });

  const next = TIERS.find((t) => t.min > qty);
  const extraDays = Math.floor(Math.max(0, qty - 1) / 50);

  return {
    qty,
    unit,
    setup,
    subtotal,
    shipping,
    total: r2(subtotal + shipping),
    payout,
    margin: r2(subtotal - payout),
    discountPct: Math.round(tier.off * 100),
    leadDays: tech.leadDays + extraDays,
    lines,
    issues,
    nextTier: next && qty > 0 ? { add: next.min - qty, pct: Math.round(next.off * 100) } : undefined,
  };
}

export const soles = (n: number) => `S/ ${n.toLocaleString("es-PE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** Adds business days (Mon–Fri) to a date. */
export function addBusinessDays(from: Date, days: number) {
  const d = new Date(from);
  let left = days;
  while (left > 0) {
    d.setDate(d.getDate() + 1);
    const wd = d.getDay();
    if (wd !== 0 && wd !== 6) left--;
  }
  return d;
}
