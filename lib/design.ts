// A design is the garment choices plus the artwork layers on each side. Shared by client and server.
import {
  COLORS,
  FABRICS,
  FITS,
  printArea,
  SIDES,
  TECHNIQUES,
  TEXT_FONTS,
  type FabricId,
  type FitId,
  type SideId,
  type TechniqueId,
  type TextFont,
} from "./catalog";

export type Layer = {
  id: string;
  kind: "image" | "text";
  /** Centre of the layer in garment cm (x from the centre line, y down from the shoulder point). */
  x: number;
  y: number;
  /** Width in cm. Height is width / aspect. */
  w: number;
  aspect: number;
  rot: number;
  /** Image layers: the uploaded file once saved (a /files/... or Blob URL), and its original name. */
  src?: string;
  name?: string;
  /** Text layers. */
  text?: string;
  font?: TextFont;
  fill?: string;
};

export type Design = {
  fit: FitId;
  fabric: FabricId;
  color: string;
  technique: TechniqueId;
  /** Serigrafía: ink colours per printed side. */
  inks: Record<SideId, number>;
  sides: Record<SideId, Layer[]>;
};

export const emptyDesign = (): Design => ({
  fit: "boxy",
  fabric: "jersey20",
  color: "blanco",
  technique: "dtf",
  inks: { front: 1, back: 1 },
  sides: { front: [], back: [] },
});

export const layerHeight = (l: Layer) => l.w / l.aspect;

/** Axis-aligned box of a (possibly rotated) layer, in cm. */
export function layerBox(l: Layer) {
  const h = layerHeight(l);
  const r = (l.rot * Math.PI) / 180;
  const c = Math.abs(Math.cos(r)), s = Math.abs(Math.sin(r));
  const bw = l.w * c + h * s, bh = l.w * s + h * c;
  return { x0: l.x - bw / 2, x1: l.x + bw / 2, y0: l.y - bh / 2, y1: l.y + bh / 2 };
}

/** The longest side of everything on one side of the garment, which sets the print size and price. */
export function sideExtent(layers: Layer[]): number {
  if (!layers.length) return 0;
  const boxes = layers.map(layerBox);
  const w = Math.max(...boxes.map((b) => b.x1)) - Math.min(...boxes.map((b) => b.x0));
  const h = Math.max(...boxes.map((b) => b.y1)) - Math.min(...boxes.map((b) => b.y0));
  return Math.max(w, h);
}

export const printedSides = (d: Design) => SIDES.filter((s) => d.sides[s].length > 0);

const HEX = /^#[0-9a-f]{6}$/i;
const num = (v: unknown, lo: number, hi: number, dflt: number) => {
  const n = typeof v === "number" && Number.isFinite(v) ? v : dflt;
  return Math.min(hi, Math.max(lo, n));
};

/**
 * Rebuilds a design from untrusted JSON, keeping only known choices and clamping every number.
 * `allowSrc` decides which artwork URLs are acceptable (the server only accepts its own uploads).
 */
export function sanitizeDesign(raw: unknown, allowSrc: (src: string) => boolean): Design | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const fit = r.fit as FitId, fabric = r.fabric as FabricId, technique = r.technique as TechniqueId;
  if (!(fit in FITS) || !(fabric in FABRICS) || !(technique in TECHNIQUES)) return null;
  const color = COLORS.find((c) => c.id === r.color)?.id;
  if (!color) return null;

  const sidesIn = (r.sides ?? {}) as Record<string, unknown>;
  const inksIn = (r.inks ?? {}) as Record<string, unknown>;
  const sides = { front: [], back: [] } as Record<SideId, Layer[]>;
  for (const side of SIDES) {
    const area = printArea(fit, side);
    const list = Array.isArray(sidesIn[side]) ? (sidesIn[side] as unknown[]).slice(0, 8) : [];
    for (const item of list) {
      if (!item || typeof item !== "object") continue;
      const l = item as Record<string, unknown>;
      const kind = l.kind === "text" ? "text" : l.kind === "image" ? "image" : null;
      if (!kind) continue;
      const layer: Layer = {
        id: String(l.id ?? "").slice(0, 40) || Math.random().toString(36).slice(2, 10),
        kind,
        x: num(l.x, area.x0, area.x1, 0),
        y: num(l.y, area.y0, area.y1, 20),
        w: num(l.w, 1, 40, 10),
        aspect: num(l.aspect, 0.05, 20, 1),
        rot: num(l.rot, -180, 180, 0),
      };
      if (kind === "image") {
        const src = typeof l.src === "string" ? l.src : "";
        if (!allowSrc(src)) return null;
        layer.src = src;
        layer.name = typeof l.name === "string" ? l.name.slice(0, 120) : undefined;
      } else {
        const text = typeof l.text === "string" ? l.text.slice(0, 80).trim() : "";
        if (!text) continue;
        layer.text = text;
        layer.font = TEXT_FONTS.includes(l.font as TextFont) ? (l.font as TextFont) : "Anton";
        layer.fill = typeof l.fill === "string" && HEX.test(l.fill) ? l.fill : "#111111";
      }
      sides[side].push(layer);
    }
  }
  return {
    fit,
    fabric,
    color,
    technique,
    inks: { front: num(inksIn.front, 1, 6, 1) | 0, back: num(inksIn.back, 1, 6, 1) | 0 },
    sides,
  };
}
