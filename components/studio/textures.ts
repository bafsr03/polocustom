// Canvas painting for the 3D tee: the fabric detail (stitches, rib, heather), the print layers and a
// procedural knit normal map. Browser-only.
import * as THREE from "three";
import type { PrintArea, TechniqueId, TextFont } from "@/lib/catalog";
import { layerHeight, type Layer } from "@/lib/design";
import type { Outline } from "./garment";

export type FontFamilies = Record<TextFont, string>;

export const FONT_STYLE: Record<TextFont, { weight: number; italic?: boolean; label: string }> = {
  Anton: { weight: 400, label: "Anton" },
  Bricolage: { weight: 800, label: "Grotesca" },
  Playfair: { weight: 700, italic: true, label: "Serif" },
  Marker: { weight: 400, label: "Marcador" },
  Mono: { weight: 700, label: "Mono" },
};

const fontString = (font: TextFont, px: number, families: FontFamilies) =>
  `${FONT_STYLE[font].italic ? "italic " : ""}${FONT_STYLE[font].weight} ${px}px ${families[font]}`;

const LINE = 1.08;
let measurer: CanvasRenderingContext2D | null = null;

/** Width / height of a text block, so a text layer keeps its shape when resized. */
export function textAspect(text: string, font: TextFont, families: FontFamilies) {
  measurer ??= document.createElement("canvas").getContext("2d");
  if (!measurer) return 3;
  measurer.font = fontString(font, 100, families);
  const lines = text.split("\n");
  const w = Math.max(...lines.map((l) => measurer!.measureText(l || " ").width));
  return Math.max(0.1, w / (lines.length * 100 * LINE));
}

export type ImageMap = Record<string, CanvasImageSource>;

/** Paints the artwork for one side into a canvas that covers that side's print area. */
export function paintPrint(
  canvas: HTMLCanvasElement,
  area: PrintArea,
  layers: Layer[],
  images: ImageMap,
  opts: { technique: TechniqueId; families: FontFamilies },
) {
  const ctx = canvas.getContext("2d")!;
  const W = canvas.width, H = canvas.height;
  const s = W / (area.x1 - area.x0);
  ctx.clearRect(0, 0, W, H);

  ctx.save();
  ctx.beginPath();
  ctx.rect(2, 2, W - 4, H - 4);
  ctx.clip();
  for (const l of layers) {
    const w = l.w * s, h = layerHeight(l) * s;
    ctx.save();
    ctx.translate((l.x - area.x0) * s, (l.y - area.y0) * s);
    ctx.rotate((l.rot * Math.PI) / 180);
    if (opts.technique === "bordado") {
      // Raised thread: a tight shadow reads as relief once lit.
      ctx.shadowColor = "rgba(0,0,0,0.38)";
      ctx.shadowBlur = Math.max(1, s * 0.08);
      ctx.shadowOffsetY = Math.max(1, s * 0.05);
    }
    if (l.kind === "image") {
      const img = images[l.id];
      if (img) ctx.drawImage(img, -w / 2, -h / 2, w, h);
    } else if (l.text && l.font) {
      const lines = l.text.split("\n");
      ctx.font = fontString(l.font, 100, opts.families);
      const widest = Math.max(...lines.map((t) => ctx.measureText(t || " ").width));
      const px = (w / widest) * 100;
      ctx.font = fontString(l.font, px, opts.families);
      ctx.fillStyle = l.fill ?? "#111";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      lines.forEach((t, i) => ctx.fillText(t, 0, (i - (lines.length - 1) / 2) * px * LINE));
    }
    ctx.restore();
  }
  ctx.restore();
}

/**
 * The editing guides (print area and the selected layer's box), on their own transparent canvas.
 * The garment shader blends it in with an opacity uniform, so guides fade without repainting anything.
 */
export function paintGuides(canvas: HTMLCanvasElement, area: PrintArea, layer: Layer | null) {
  const ctx = canvas.getContext("2d")!;
  const W = canvas.width, H = canvas.height;
  const s = W / (area.x1 - area.x0);
  ctx.clearRect(0, 0, W, H);
  ctx.lineCap = "round";
  ctx.lineWidth = Math.max(1.5, s * 0.07);
  ctx.strokeStyle = "rgba(246,95,0,0.6)";
  ctx.setLineDash([s * 0.5, s * 0.5]);
  ctx.strokeRect(4, 4, W - 8, H - 8);
  if (!layer) return;
  const w = layer.w * s, h = layerHeight(layer) * s;
  ctx.save();
  ctx.translate((layer.x - area.x0) * s, (layer.y - area.y0) * s);
  ctx.rotate((layer.rot * Math.PI) / 180);
  ctx.lineWidth = Math.max(2, s * 0.12);
  ctx.strokeStyle = "#f65f00";
  ctx.setLineDash([s * 0.6, s * 0.4]);
  ctx.strokeRect(-w / 2 - s * 0.3, -h / 2 - s * 0.3, w + s * 0.6, h + s * 0.6);
  // Corner handles, so the box reads as "this is selected" at a glance.
  ctx.setLineDash([]);
  ctx.fillStyle = "#f65f00";
  const r = Math.max(3, s * 0.35);
  for (const [cx, cy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    ctx.beginPath();
    ctx.arc(cx * (w / 2 + s * 0.3), cy * (h / 2 + s * 0.3), r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/** White base the garment colour multiplies over: stitches at hem and cuffs, a rib at the neck, heather specks. */
export function paintDetail(
  canvas: HTMLCanvasElement,
  bounds: { x0: number; x1: number; y0: number; y1: number },
  outline: Outline,
  opts: { heather: boolean; dark: boolean },
) {
  const ctx = canvas.getContext("2d")!;
  const W = canvas.width, H = canvas.height;
  const sx = W / (bounds.x1 - bounds.x0), sy = H / (bounds.y1 - bounds.y0);
  const P = (x: number, y: number): [number, number] => [(x - bounds.x0) * sx, (y - bounds.y0) * sy];
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, W, H);

  if (opts.heather) {
    const img = ctx.getImageData(0, 0, W, H);
    for (let i = 0; i < img.data.length; i += 4) {
      const v = 255 - Math.pow(Math.random(), 3) * 70 + (Math.random() < 0.04 ? 25 : 0);
      img.data[i] = img.data[i + 1] = img.data[i + 2] = Math.min(255, v);
    }
    ctx.putImageData(img, 0, 0);
  }

  const shade = opts.dark ? "rgba(255,255,255,0.55)" : "rgba(0,0,0,0.13)";
  const pts = outline.pts;
  const inward = (a: [number, number], b: [number, number], dist: number): [number, number] => {
    const dx = b[0] - a[0], dy = b[1] - a[1];
    const len = Math.hypot(dx, dy) || 1;
    let nx = -dy / len, ny = dx / len;
    const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
    // Pick the normal pointing into the garment.
    if (!pointIn(pts, mx + nx, my + ny)) { nx = -nx; ny = -ny; }
    return [nx * dist, ny * dist];
  };

  ctx.lineCap = "round";
  // Double-needle stitch 1.8 cm in from every opening except the neck, which gets a rib band.
  ctx.strokeStyle = shade;
  ctx.lineWidth = Math.max(1, sx * 0.07);
  ctx.setLineDash([sx * 0.35, sx * 0.22]);
  for (let i = 0; i < pts.length; i++) {
    if (!outline.open[i]) continue;
    const a = pts[i], b = pts[(i + 1) % pts.length];
    const isNeck = a[1] < 12 && b[1] < 12;
    if (isNeck) continue;
    for (const d of [1.8, 2.25]) {
      const [ox, oy] = inward(a, b, d);
      ctx.beginPath();
      ctx.moveTo(...P(a[0] + ox, a[1] + oy));
      ctx.lineTo(...P(b[0] + ox, b[1] + oy));
      ctx.stroke();
    }
  }

  // Neck rib: a slightly deeper band with fine vertical ribs, then its stitch line.
  ctx.setLineDash([]);
  const neck = outline.neck;
  ctx.strokeStyle = opts.dark ? "rgba(0,0,0,0.18)" : "rgba(0,0,0,0.07)";
  ctx.lineWidth = sx * 3.6;
  ctx.beginPath();
  neck.forEach(([x, y], i) => (i ? ctx.lineTo(...P(x, y)) : ctx.moveTo(...P(x, y))));
  ctx.stroke();
  ctx.strokeStyle = shade;
  ctx.lineWidth = Math.max(1, sx * 0.07);
  ctx.setLineDash([sx * 0.35, sx * 0.22]);
  ctx.beginPath();
  neck.forEach(([x, y], i) => {
    const r = Math.hypot(x, y) || 1;
    const q = P(x + (x / r) * 1.9, y + (y / r) * 1.9);
    if (i) ctx.lineTo(...q);
    else ctx.moveTo(...q);
  });
  ctx.stroke();
}

function pointIn(pts: [number, number][], x: number, y: number) {
  let c = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i], [xj, yj] = pts[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}

/** A tileable soft-knit normal map. */
export function fabricNormalMap(size = 256): THREE.DataTexture {
  const rand = (() => {
    let s = 1337;
    return () => ((s = (s * 16807) % 2147483647) / 2147483647);
  })();
  const height = new Float32Array(size * size);
  for (const [cells, amp] of [[8, 1], [16, 0.5], [48, 0.28]] as const) {
    const g = Array.from({ length: cells * cells }, rand);
    const at = (x: number, y: number) => g[((y + cells) % cells) * cells + ((x + cells) % cells)];
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const fx = (x / size) * cells, fy = (y / size) * cells;
        const ix = Math.floor(fx), iy = Math.floor(fy);
        const tx = fx - ix, ty = fy - iy;
        const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
        const v = at(ix, iy) * (1 - sx) * (1 - sy) + at(ix + 1, iy) * sx * (1 - sy) + at(ix, iy + 1) * (1 - sx) * sy + at(ix + 1, iy + 1) * sx * sy;
        height[y * size + x] += v * amp;
      }
    }
  }
  // Fine wales running down the fabric.
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) height[y * size + x] += Math.sin((x / size) * Math.PI * 2 * 64) * 0.12;

  const data = new Uint8Array(size * size * 4);
  const h = (x: number, y: number) => height[((y + size) % size) * size + ((x + size) % size)];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (h(x + 1, y) - h(x - 1, y)) * 2.2, dy = (h(x, y + 1) - h(x, y - 1)) * 2.2;
      const len = Math.hypot(dx, dy, 1);
      const i = (y * size + x) * 4;
      data[i] = ((-dx / len) * 0.5 + 0.5) * 255;
      data[i + 1] = ((-dy / len) * 0.5 + 0.5) * 255;
      data[i + 2] = ((1 / len) * 0.5 + 0.5) * 255;
      data[i + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

/** A soft elliptical floor shadow. */
export function contactShadowTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const ctx = c.getContext("2d")!;
  const g = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
  g.addColorStop(0, "rgba(0,0,0,0.34)");
  g.addColorStop(0.5, "rgba(0,0,0,0.12)");
  g.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
