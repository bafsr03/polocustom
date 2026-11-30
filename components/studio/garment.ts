// Builds a 3D tee from its flat pattern measures, with no model files.
//
// Each panel (front, back) starts as the flat 2D outline of the garment in cm. A grid is laid over it,
// points outside are pulled onto the outline, and the panel is "inflated": the further a point is from a
// seam, the further it rises, with a rounded profile. Sleeves come out as tubes, the torso as a gently
// curved chest, and seams pinch shut where front meets back. Openings (neck, hem, cuffs) are left out of
// the seam distance so they stay open, which is what makes it read as a garment rather than a cushion.
import * as THREE from "three";
import { FITS, type FitId, type SizeId } from "@/lib/catalog";

type Pt = [number, number];

const SHAPE: Record<FitId, {
  neckHalf: number;
  frontNeck: number;
  backNeck: number;
  drop: number;
  shoulderOut: number;
  armhole: number;
  angle: number;
  cuff: number;
  flare: number;
  R: number;
  bulge: number;
}> = {
  regular: { neckHalf: 8.5, frontNeck: 9, backNeck: 2.2, drop: 4.5, shoulderOut: -3, armhole: 21, angle: 30, cuff: 16.5, flare: 0.8, R: 8.5, bulge: 2.6 },
  // Fallback shape for the B-001 model while (or if) it can't load.
  boxy: { neckHalf: 9.5, frontNeck: 8.7, backNeck: 3.9, drop: 6, shoulderOut: 4, armhole: 24, angle: 32, cuff: 21, flare: 0, R: 9.5, bulge: 2.2 },
  oversize: { neckHalf: 9.5, frontNeck: 9.5, backNeck: 2.5, drop: 6, shoulderOut: 5, armhole: 25, angle: 34, cuff: 20, flare: 0, R: 9.5, bulge: 2.2 },
};

export type Outline = { pts: Pt[]; open: boolean[]; neck: Pt[] };

/** The flat outline of one panel, clockwise from the neck centre, with which segments are openings. */
export function outline(fit: FitId, size: SizeId, side: "front" | "back"): Outline {
  const m = FITS[fit].measures[size];
  const s = SHAPE[fit];
  const halfW = m.width / 2;
  const L = m.length;
  const depth = side === "front" ? s.frontNeck : s.backNeck;

  // Right half as runs of points, each run flagged open (an opening) or closed (a seam).
  const runs: { pts: Pt[]; open: boolean }[] = [];

  const neck: Pt[] = [];
  for (let i = 0; i <= 12; i++) {
    const t = (i / 12) * (Math.PI / 2);
    neck.push([s.neckHalf * Math.sin(t), depth * Math.cos(t)]);
  }
  runs.push({ pts: neck, open: true });

  const shoulder: Pt = [halfW + s.shoulderOut, s.drop];
  runs.push({ pts: [neck[neck.length - 1], shoulder], open: false });

  const a = (s.angle * Math.PI) / 180;
  const dir: Pt = [Math.cos(a), Math.sin(a)];
  const nrm: Pt = [-Math.sin(a), Math.cos(a)];
  const cuffTop: Pt = [shoulder[0] + dir[0] * m.sleeve, shoulder[1] + dir[1] * m.sleeve];
  const cuffBottom: Pt = [cuffTop[0] + nrm[0] * s.cuff, cuffTop[1] + nrm[1] * s.cuff];
  runs.push({ pts: [shoulder, cuffTop], open: false });
  runs.push({ pts: [cuffTop, cuffBottom], open: true });

  // Underseam into a rounded armpit, then the side seam.
  const pit: Pt = [halfW, s.drop + s.armhole];
  const hemSide: Pt = [halfW + s.flare, L];
  const lerp = (p: Pt, q: Pt, t: number): Pt => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
  const A = lerp(cuffBottom, pit, 0.8), B = lerp(pit, hemSide, 0.1);
  const curve: Pt[] = [cuffBottom];
  for (let i = 0; i <= 8; i++) {
    const t = i / 8;
    const u = 1 - t;
    curve.push([u * u * A[0] + 2 * u * t * pit[0] + t * t * B[0], u * u * A[1] + 2 * u * t * pit[1] + t * t * B[1]]);
  }
  curve.push(hemSide);
  runs.push({ pts: curve, open: false });
  runs.push({ pts: [hemSide, [0, L]], open: true });

  // Flatten the right half (points shared between runs appear once).
  const R: { p: Pt; open: boolean }[] = [];
  for (const run of runs) {
    for (let i = 0; i < run.pts.length - 1; i++) R.push({ p: run.pts[i], open: run.open });
  }
  R.push({ p: [0, L], open: true });
  const n = R.length - 1;

  const pts: Pt[] = [];
  const open: boolean[] = [];
  for (let i = 0; i <= n; i++) {
    pts.push(R[i].p);
    if (i < n) open.push(R[i].open);
  }
  open.push(R[n - 1].open);
  for (let k = n - 1; k >= 1; k--) {
    pts.push([-R[k].p[0], R[k].p[1]]);
    open.push(R[k - 1].open);
  }
  const neckFull: Pt[] = [...neck.slice().reverse().map(([x, y]) => [-x, y] as Pt), ...neck.slice(1)];
  return { pts, open, neck: neckFull };
}

function inside(pts: Pt[], x: number, y: number) {
  let c = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i], [xj, yj] = pts[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}

function nearestOnSegment(px: number, py: number, a: Pt, b: Pt): [number, number, number] {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const len2 = dx * dx + dy * dy || 1;
  const t = Math.max(0, Math.min(1, ((px - a[0]) * dx + (py - a[1]) * dy) / len2));
  const x = a[0] + dx * t, y = a[1] + dy * t;
  return [x, y, (px - x) ** 2 + (py - y) ** 2];
}

export type Panel = {
  geometry: THREE.BufferGeometry;
  /** Flat bounds in garment cm, which the UVs span. */
  bounds: { x0: number; x1: number; y0: number; y1: number };
  /** The neckline in panel space, for the collar rib. */
  collar: THREE.Vector3[];
  /** World y of garment y = 0 (the shoulder point). */
  yOffset: number;
  length: number;
  outline: Outline;
};

/** Height of the inflated surface at a flat point. */
function heightAt(o: Outline, s: (typeof SHAPE)[FitId], halfW: number, x: number, y: number) {
  let d2 = Infinity;
  for (let i = 0; i < o.pts.length; i++) {
    if (o.open[i]) continue;
    const [, , dd] = nearestOnSegment(x, y, o.pts[i], o.pts[(i + 1) % o.pts.length]);
    if (dd < d2) d2 = dd;
  }
  const d = Math.sqrt(d2);
  const t = Math.min(d / s.R, 1);
  let z = s.R * Math.sqrt(1 - (1 - t) * (1 - t));
  const across = 1 - (x / halfW) ** 2;
  if (across > 0) z += s.bulge * across * t;
  // A few soft folds so it doesn't look machined.
  z += t * 0.28 * (Math.sin(y * 0.42 + Math.sin(x * 0.11) * 1.4) * 0.6 + Math.sin(x * 0.23 - y * 0.17) * 0.4);
  return z;
}

export function buildPanel(fit: FitId, size: SizeId, side: "front" | "back", step = 0.7): Panel {
  const o = outline(fit, size, side);
  const s = SHAPE[fit];
  const m = FITS[fit].measures[size];
  const halfW = m.width / 2;

  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const [x, y] of o.pts) {
    x0 = Math.min(x0, x); x1 = Math.max(x1, x);
    y0 = Math.min(y0, y); y1 = Math.max(y1, y);
  }
  // Pad by one cell so the outline is fully covered.
  x0 -= step; x1 += step; y0 -= step; y1 += step;
  const cols = Math.ceil((x1 - x0) / step) + 1;
  const rows = Math.ceil((y1 - y0) / step) + 1;

  const flat = new Float32Array(cols * rows * 2);
  const isIn = new Uint8Array(cols * rows);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const i = r * cols + c;
      let x = x0 + c * step, y = y0 + r * step;
      if (inside(o.pts, x, y)) isIn[i] = 1;
      else {
        let best: [number, number, number] = [x, y, Infinity];
        for (let k = 0; k < o.pts.length; k++) {
          const cand = nearestOnSegment(x, y, o.pts[k], o.pts[(k + 1) % o.pts.length]);
          if (cand[2] < best[2]) best = cand;
        }
        x = best[0]; y = best[1];
      }
      flat[i * 2] = x;
      flat[i * 2 + 1] = y;
    }
  }

  const yOffset = m.length / 2 + 2;
  const pos = new Float32Array(cols * rows * 3);
  const uv = new Float32Array(cols * rows * 2);
  for (let i = 0; i < cols * rows; i++) {
    const x = flat[i * 2], y = flat[i * 2 + 1];
    pos[i * 3] = x;
    pos[i * 3 + 1] = yOffset - y;
    pos[i * 3 + 2] = heightAt(o, s, halfW, x, y);
    uv[i * 2] = (x - x0) / (x1 - x0);
    uv[i * 2 + 1] = 1 - (y - y0) / (y1 - y0);
  }

  const index: number[] = [];
  const keep = (a: number, b: number, c: number) => {
    if (!isIn[a] && !isIn[b] && !isIn[c]) return false;
    const cx = (flat[a * 2] + flat[b * 2] + flat[c * 2]) / 3;
    const cy = (flat[a * 2 + 1] + flat[b * 2 + 1] + flat[c * 2 + 1]) / 3;
    if (inside(o.pts, cx, cy)) return true;
    // Sliver on the outline: keep it only if it hugs the edge (it closes the silhouette).
    let d2 = Infinity;
    for (let k = 0; k < o.pts.length; k++) d2 = Math.min(d2, nearestOnSegment(cx, cy, o.pts[k], o.pts[(k + 1) % o.pts.length])[2]);
    return d2 < (step * 0.35) ** 2;
  };
  for (let r = 0; r < rows - 1; r++) {
    for (let c = 0; c < cols - 1; c++) {
      const a = r * cols + c, b = a + 1, d = a + cols, e = d + 1;
      // Counter-clockwise seen from +z, so normals face out of the front.
      if (keep(a, d, b)) index.push(a, d, b);
      if (keep(b, d, e)) index.push(b, d, e);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geometry.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  // Flat target for the 2D view: the same panel laid on the table (z = 0, facing the camera).
  const flatPos = new Float32Array(pos.length);
  const flatNrm = new Float32Array(pos.length);
  for (let i = 0; i < cols * rows; i++) {
    flatPos[i * 3] = pos[i * 3];
    flatPos[i * 3 + 1] = pos[i * 3 + 1];
    flatNrm[i * 3 + 2] = 1;
  }
  geometry.morphAttributes.position = [new THREE.BufferAttribute(flatPos, 3)];
  geometry.morphAttributes.normal = [new THREE.BufferAttribute(flatNrm, 3)];

  const collar = o.neck.map(([x, y]) => new THREE.Vector3(x, yOffset - y, heightAt(o, s, halfW, x, y) - 0.15));
  return { geometry, bounds: { x0, x1, y0, y1 }, collar, yOffset, length: m.length, outline: o };
}
