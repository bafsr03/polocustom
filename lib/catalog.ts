// Everything a customer can choose, and what each choice costs.
// `price` is what the customer pays, `cost` is what the partner workshop is paid. The gap is our margin.
// Shared by the studio (client) and the order API (server), so a quote is computed the same way on both.

export const CURRENCY = "PEN";
export const BRAND = "PoloCustom";

export type FitId = "regular" | "oversize" | "boxy";
export type SizeId = "S" | "M" | "L";
export type SideId = "front" | "back";
export type FabricId = "jersey30" | "jersey20" | "heavy" | "pima" | "dryfit";
export type TechniqueId = "dtf" | "serigrafia" | "bordado" | "sublimacion";
export type ShipId = "recojo" | "lima" | "provincia";

export const SIZES: SizeId[] = ["S", "M", "L"];
export const SIDES: SideId[] = ["front", "back"];
export const SIDE_LABEL: Record<SideId, string> = { front: "Frente", back: "Espalda" };

/** Flat garment measures in cm: length from the high shoulder point, chest width laid flat, sleeve length. */
export type Measures = { length: number; width: number; sleeve: number };

export type Fit = {
  id: FitId;
  name: string;
  blurb: string;
  price: number;
  cost: number;
  measures: Record<SizeId, Measures>;
  /** A CLO3D glTF export of the garment (size M). Without one, the 3D tee is generated from the measures. */
  model?: string;
};

// Regular M (72 x 53) and Oversize M (76 x 63) are the measures from the first PoloCustom MVP.
// Boxy is our own B-001 pattern: M measured from the CLO pattern pieces (61 flat chest, 65 front length,
// 21 sleeve); S and L are graded ±3 / ±2 / ±1 until the real graded pieces are exported.
export const FITS: Record<FitId, Fit> = {
  boxy: {
    id: "boxy",
    name: "Boxy B-001",
    blurb: "Nuestro molde: ancho, corto, hombro caído",
    price: 42,
    cost: 27,
    measures: {
      S: { length: 63, width: 58, sleeve: 20 },
      M: { length: 65, width: 61, sleeve: 21 },
      L: { length: 67, width: 64, sleeve: 22 },
    },
    model: "/models/b001/B.gltf",
  },
  regular: {
    id: "regular",
    name: "Regular",
    blurb: "Corte clásico recto",
    price: 35,
    cost: 22,
    measures: {
      S: { length: 70, width: 50, sleeve: 19 },
      M: { length: 72, width: 53, sleeve: 20 },
      L: { length: 74, width: 56, sleeve: 21 },
    },
  },
  oversize: {
    id: "oversize",
    name: "Oversize",
    blurb: "Amplio, hombro caído",
    price: 42,
    cost: 27,
    measures: {
      S: { length: 73, width: 60, sleeve: 22 },
      M: { length: 76, width: 63, sleeve: 23 },
      L: { length: 79, width: 66, sleeve: 24 },
    },
  },
};

export type Fabric = { id: FabricId; name: string; weight: string; blurb: string; price: number; cost: number };

export const FABRICS: Record<FabricId, Fabric> = {
  jersey30: { id: "jersey30", name: "Jersey 30/1", weight: "150 g", blurb: "Algodón peinado, ligero y fresco", price: 0, cost: 0 },
  jersey20: { id: "jersey20", name: "Jersey 20/1", weight: "180 g", blurb: "Más cuerpo, el clásico de Gamarra", price: 5, cost: 3 },
  heavy: { id: "heavy", name: "Heavy 24/1", weight: "240 g", blurb: "Grueso y estructurado, ideal oversize", price: 10, cost: 6 },
  pima: { id: "pima", name: "Algodón Pima", weight: "170 g", blurb: "Fibra peruana extra suave", price: 16, cost: 10 },
  dryfit: { id: "dryfit", name: "Dry fit", weight: "140 g", blurb: "Poliéster deportivo, único apto para sublimar", price: 3, cost: 2 },
};

export type GarmentColor = { id: string; name: string; hex: string; light: boolean; heather?: boolean };

export const COLORS: GarmentColor[] = [
  { id: "blanco", name: "Blanco", hex: "#f4f3ef", light: true },
  { id: "negro", name: "Negro", hex: "#1b1b1c", light: false },
  { id: "jaspe", name: "Gris jaspe", hex: "#a3a3a0", light: true, heather: true },
  { id: "marino", name: "Azul marino", hex: "#1f2a44", light: false },
  { id: "arena", name: "Arena", hex: "#d9cbb0", light: true },
  { id: "olivo", name: "Verde olivo", hex: "#5b6142", light: false },
  { id: "celeste", name: "Celeste", hex: "#a9c5de", light: true },
  { id: "palorosa", name: "Palo rosa", hex: "#e2bdb5", light: true },
  { id: "rojo", name: "Rojo", hex: "#a3212b", light: false },
  { id: "chocolate", name: "Chocolate", hex: "#4b3527", light: false },
];

export const colorById = (id: string) => COLORS.find((c) => c.id === id) ?? COLORS[0];

/** A print's size class comes from the longest side of everything printed on one side of the garment. */
export type PrintClass = "S" | "M" | "L";
export const PRINT_CLASS_LABEL: Record<PrintClass, string> = { S: "Logo (hasta 12 cm)", M: "Mediano (hasta 22 cm)", L: "Grande (hasta 40 cm)" };
export const printClass = (longestCm: number): PrintClass => (longestCm <= 12 ? "S" : longestCm <= 22 ? "M" : "L");

export type Technique = {
  id: TechniqueId;
  name: string;
  blurb: string;
  minQty: number;
  leadDays: number;
  /** Per printed side, by print size class. */
  zone: Record<PrintClass, { price: number; cost: number }>;
  /** Serigrafía only: per ink colour, per printed side, per piece. */
  perInk?: { price: number; cost: number };
  /** One-time set-up per printed side (screens, embroidery digitising). Serigrafía multiplies it by inks. */
  setup?: { price: number; cost: number };
  maxCm?: number;
};

export const TECHNIQUES: Record<TechniqueId, Technique> = {
  dtf: {
    id: "dtf",
    name: "DTF",
    blurb: "Transfer a todo color: fotos, degradados, detalle fino. Desde 1 unidad.",
    minQty: 1,
    leadDays: 3,
    zone: { S: { price: 6, cost: 3.5 }, M: { price: 10, cost: 6 }, L: { price: 16, cost: 9.5 } },
  },
  serigrafia: {
    id: "serigrafia",
    name: "Serigrafía",
    blurb: "La más durable, colores planos. Rinde desde 24 unidades.",
    minQty: 24,
    leadDays: 5,
    zone: { S: { price: 1.5, cost: 1 }, M: { price: 2, cost: 1.2 }, L: { price: 3, cost: 1.8 } },
    perInk: { price: 2.5, cost: 1.5 },
    setup: { price: 30, cost: 20 },
  },
  bordado: {
    id: "bordado",
    name: "Bordado",
    blurb: "Hilo de alta densidad, acabado premium. Logos de hasta 12 cm.",
    minQty: 6,
    leadDays: 5,
    zone: { S: { price: 12, cost: 7 }, M: { price: 12, cost: 7 }, L: { price: 12, cost: 7 } },
    setup: { price: 35, cost: 25 },
    maxCm: 12,
  },
  sublimacion: {
    id: "sublimacion",
    name: "Sublimación",
    blurb: "La tinta entra en la fibra y no se siente. Solo dry fit de color claro.",
    minQty: 1,
    leadDays: 4,
    zone: { S: { price: 5, cost: 2.5 }, M: { price: 8, cost: 4.5 }, L: { price: 12, cost: 7 } },
  },
};

/** Volume discounts. `off` comes off the customer price, `costOff` off what the workshop is paid. */
export const TIERS = [
  { min: 1, off: 0, costOff: 0 },
  { min: 12, off: 0.08, costOff: 0.04 },
  { min: 24, off: 0.12, costOff: 0.07 },
  { min: 50, off: 0.16, costOff: 0.1 },
  { min: 100, off: 0.2, costOff: 0.12 },
] as const;

export const SHIPPING: Record<ShipId, { name: string; blurb: string; price: number }> = {
  recojo: { name: "Recojo en Gamarra", blurb: "La Victoria, Lima. Gratis", price: 0 },
  lima: { name: "Delivery Lima", blurb: "Lima Metropolitana y Callao", price: 12 },
  provincia: { name: "Envío a provincia", blurb: "Agencia (Shalom / Olva)", price: 22 },
};
export const FREE_SHIPPING_FROM = 300;

/** Where artwork may go on each side, in garment cm: x from the centre line, y down from the shoulder point. */
export type PrintArea = { x0: number; x1: number; y0: number; y1: number };

export function printArea(fit: FitId, side: SideId): PrintArea {
  const half = fit === "regular" ? 16 : 17;
  return side === "front" ? { x0: -half, x1: half, y0: 10, y1: 52 } : { x0: -half, x1: half, y0: 5, y1: 50 };
}

/** Placement shortcuts, as layer centres plus a suggested width. */
export const PRESETS: Record<SideId, { id: string; name: string; x: number; y: number; w: number }[]> = {
  front: [
    { id: "centro", name: "Pecho centro", x: 0, y: 22, w: 24 },
    { id: "izq", name: "Pecho izquierdo", x: 9, y: 17, w: 9 },
    { id: "der", name: "Pecho derecho", x: -9, y: 17, w: 9 },
  ],
  back: [
    { id: "completa", name: "Espalda completa", x: 0, y: 24, w: 28 },
    { id: "nuca", name: "Nuca", x: 0, y: 9, w: 8 },
    { id: "baja", name: "Espalda baja", x: 0, y: 44, w: 18 },
  ],
};

export const TEXT_FONTS = ["Anton", "Bricolage", "Playfair", "Marker", "Mono"] as const;
export type TextFont = (typeof TEXT_FONTS)[number];

/** Height and build to a size, per fit. Oversize already carries the room, so it's sized the same. */
export function recommendSize(heightCm: number, build: "delgado" | "medio" | "robusto"): SizeId {
  let i = heightCm < 166 ? 0 : heightCm < 178 ? 1 : 2;
  if (build === "robusto") i += 1;
  if (build === "delgado" && heightCm < 172) i -= 1;
  return SIZES[Math.max(0, Math.min(2, i))];
}
