"use client";

// The live garment, in 3D or laid flat (2D). Owns the three.js scene; React feeds it the design.
//
// Performance: frames are only rendered while something moves (camera, fades, the 2D/3D unfold, paints),
// the loop stops when the canvas is off screen, and phones get a lighter quality tier.
import { useEffect, useImperativeHandle, useLayoutEffect, useRef, useState, type Ref } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { GLTFLoader, type GLTF } from "three/addons/loaders/GLTFLoader.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { colorById, FABRICS, FITS, printArea, SIDES, type FitId, type SideId, type SizeId } from "@/lib/catalog";
import { layerHeight, type Design, type Layer } from "@/lib/design";
import { buildPanel, type Panel } from "./garment";
import { contactShadowTexture, fabricNormalMap, paintDetail, paintGuides, paintPrint, type FontFamilies, type ImageMap } from "./textures";

export type View = "front" | "back" | "three";
export type Mode = "3d" | "2d";
/** What the 2D view frames: the whole pattern or one body piece. */
export type Focus2D = "all" | "front" | "back";

export type ViewerHandle = {
  /** A still of the garment (always 3D) over the backdrop, as PNG. */
  snapshot: (view: View, opts?: { width?: number; height?: number; watermark?: string }) => Promise<Blob | null>;
  /** A 360° turn as a video, or null if the browser can't record. */
  record: (seconds?: number) => Promise<{ blob: Blob; ext: string } | null>;
  /** Zoom by a factor (below 1 = closer), animated and within limits. */
  zoom: (factor: number) => void;
};

type Props = {
  design: Design;
  size: SizeId;
  images: ImageMap;
  families: FontFamilies;
  backdrop: string;
  view: View;
  /** Bumped to re-apply the same view. */
  viewNonce?: number;
  /** 3D garment, or its front and back laid flat. */
  mode?: Mode;
  /** The side being designed (used when a tap deselects). */
  side?: SideId;
  /** What the 2D view frames; bump focusNonce to re-frame the same thing. */
  focus?: Focus2D;
  focusNonce?: number;
  autoRotate?: boolean;
  /** Show editing guides (print area, selection box) while a layer is being worked on. */
  guides?: boolean;
  selectedId?: string | null;
  interactive?: boolean;
  /** Display only: no orbiting, and touches scroll the page instead of turning the garment. */
  locked?: boolean;
  onSelect?: (side: SideId, id: string | null) => void;
  onMove?: (side: SideId, id: string, x: number, y: number) => void;
  className?: string;
  ref?: Ref<ViewerHandle>;
};

const AZIMUTH: Record<View, number> = { front: 0, back: Math.PI, three: -Math.PI * 0.24 };
const TARGET = new THREE.Vector3(0, 2, 0);
const GUIDE_HOLD_MS = 1500;
const smooth = (t: number) => t * t * (3 - 2 * t);

type Quality = { dpr: number; shadows: boolean; printPx: number; guidePx: number; detailPx: number; step: number };

function quality(): Quality {
  const low = window.matchMedia("(pointer: coarse)").matches || Math.min(window.screen.width, window.screen.height) < 820;
  return low
    ? { dpr: Math.min(window.devicePixelRatio, 1.5), shadows: false, printPx: 1280, guidePx: 640, detailPx: 512, step: 1 }
    : { dpr: Math.min(window.devicePixelRatio, 2), shadows: true, printPx: 2048, guidePx: 1024, detailPx: 1024, step: 0.7 };
}

/** One printable side: the mesh to hit-test, how its UVs map to garment cm, and its print and guide layers. */
type SideRig = {
  base: THREE.Mesh;
  cmToUv: (x: number, y: number) => [number, number];
  toCm: (u: number, v: number) => [number, number];
  printCanvas: HTMLCanvasElement;
  printTex: THREE.CanvasTexture;
  guideCanvas: HTMLCanvasElement;
  guideTex: THREE.CanvasTexture;
  printMat: THREE.MeshPhysicalMaterial;
  printKey?: Record<string, unknown> | null;
  guideKey?: Record<string, unknown> | null;
  /** Generated garments paint their own stitches and rib; models carry real ones. */
  detail?: { canvas: HTMLCanvasElement; tex: THREE.CanvasTexture; panel: Panel; key?: string };
};

type FlatView = { center: THREE.Vector3; w: number; h: number };

/** A built garment: what to add to the scene, what to recolour, how to lay it flat, how to tear it down. */
type Built = {
  root: THREE.Object3D;
  rigs: Record<SideId, SideRig>;
  fabric: THREE.MeshPhysicalMaterial[];
  trims: THREE.MeshPhysicalMaterial[];
  threads: THREE.MeshStandardMaterial[];
  /** 0 = sewn garment, 1 = front and back laid flat side by side. */
  flatten: (t: number) => void;
  /** Where the flat pattern (or one piece of it) sits in the world, and its size in cm, for the 2D camera. */
  flatView: (focus: Focus2D) => FlatView;
  dispose: () => void;
};

const modelCache: Record<string, Promise<GLTF>> = {};
const loadModel = (url: string) =>
  (modelCache[url] ??= new GLTFLoader().loadAsync(url).catch((e) => {
    delete modelCache[url];
    throw e;
  }));

function fabricMaterial(normalMap: THREE.Texture | null) {
  const m = new THREE.MeshPhysicalMaterial({ normalMap, roughness: 0.92, sheen: 0.6, sheenRoughness: 0.8, side: THREE.DoubleSide });
  // The inside of the garment, seen through the neck and hem, sits in shade.
  m.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace("#include <map_fragment>", "#include <map_fragment>\n if (!gl_FrontFacing) diffuseColor.rgb *= 0.42;");
  };
  return m;
}

function canvasTexture(canvas: HTMLCanvasElement, anisotropy: number) {
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = anisotropy;
  return t;
}

/**
 * The print layer for one side: the artwork canvas laid over the same geometry, plus a guide canvas the shader
 * blends in by `guideOpacity`. Fading guides is then a uniform change, never a repaint.
 */
function printLayer(
  geometry: THREE.BufferGeometry,
  area: { x0: number; x1: number; y0: number; y1: number },
  cmToUv: SideRig["cmToUv"],
  normalMap: THREE.Texture | null,
  q: Quality,
  guideOpacity: { value: number },
) {
  const aspect = (area.x1 - area.x0) / (area.y1 - area.y0);
  const printCanvas = document.createElement("canvas");
  printCanvas.height = q.printPx;
  printCanvas.width = Math.round(q.printPx * aspect);
  const guideCanvas = document.createElement("canvas");
  guideCanvas.height = q.guidePx;
  guideCanvas.width = Math.round(q.guidePx * aspect);
  const printTex = canvasTexture(printCanvas, 8);
  const guideTex = canvasTexture(guideCanvas, 4);

  // Map the print area's rectangle in UV space onto the whole canvas (canvas top = area top).
  const [uL, vT] = cmToUv(area.x0, area.y0);
  const [uR, vB] = cmToUv(area.x1, area.y1);
  for (const t of [printTex, guideTex]) {
    t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
    t.repeat.set(1 / (uR - uL), 1 / (vT - vB));
    t.offset.set(-uL / (uR - uL), -vB / (vT - vB));
  }

  const printMat = new THREE.MeshPhysicalMaterial({
    map: printTex,
    normalMap,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -4,
    roughness: 0.6,
  });
  printMat.onBeforeCompile = (shader) => {
    shader.uniforms.guideMap = { value: guideTex };
    shader.uniforms.guideOpacity = guideOpacity;
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <map_pars_fragment>", "#include <map_pars_fragment>\nuniform sampler2D guideMap;\nuniform float guideOpacity;")
      .replace(
        "#include <map_fragment>",
        `#include <map_fragment>
        vec4 guide = texture2D(guideMap, vMapUv);
        float ga = guide.a * guideOpacity;
        diffuseColor.rgb = mix(diffuseColor.rgb, guide.rgb, ga);
        diffuseColor.a = max(diffuseColor.a, ga);
        // Clamped edges smear border texels across the panel: keep everything inside the print rectangle.
        diffuseColor.a *= step(0.0, vMapUv.x) * step(vMapUv.x, 1.0) * step(0.0, vMapUv.y) * step(vMapUv.y, 1.0);`,
      );
  };
  printMat.customProgramCacheKey = () => "print-with-guides";
  const mesh = new THREE.Mesh(geometry, printMat);
  mesh.receiveShadow = true;
  mesh.renderOrder = 1;
  return { printCanvas, printTex, guideCanvas, guideTex, printMat, mesh };
}

/** The generated tee (see garment.ts). Flat: front slides left, back swings round and slides right. */
function buildProcedural(fit: FitId, size: SizeId, knit: THREE.DataTexture, q: Quality, guideOpacity: { value: number }): Built {
  const root = new THREE.Group();
  const fabric: THREE.MeshPhysicalMaterial[] = [];
  const trims: THREE.MeshPhysicalMaterial[] = [];
  const disposables: { dispose: () => void }[] = [];
  const rigs = {} as Record<SideId, SideRig>;
  const parts = {} as Record<SideId, { group: THREE.Group; meshes: THREE.Mesh[]; rib: THREE.Mesh; panel: Panel }>;

  for (const side of SIDES) {
    const panel = buildPanel(fit, size, side, q.step);
    const b = panel.bounds;
    const canvas = document.createElement("canvas");
    canvas.width = q.detailPx;
    canvas.height = Math.round((q.detailPx * (b.y1 - b.y0)) / (b.x1 - b.x0));
    const tex = canvasTexture(canvas, 4);
    const normalTex = knit.clone();
    normalTex.repeat.set((b.x1 - b.x0) / 9, (b.y1 - b.y0) / 9);
    normalTex.needsUpdate = true;

    const baseMat = fabricMaterial(normalTex);
    baseMat.map = tex;
    const base = new THREE.Mesh(panel.geometry, baseMat);
    base.castShadow = base.receiveShadow = q.shadows;

    const bw = b.x1 - b.x0, bh = b.y1 - b.y0;
    const cmToUv = (x: number, y: number): [number, number] => [(x - b.x0) / bw, 1 - (y - b.y0) / bh];
    const toCm = (u: number, v: number): [number, number] => [b.x0 + u * bw, b.y0 + (1 - v) * bh];
    const pr = printLayer(panel.geometry, printArea(fit, side), cmToUv, normalTex, q, guideOpacity);

    const ribMat = new THREE.MeshPhysicalMaterial({ roughness: 0.95, sheen: 0.5, sheenRoughness: 0.8 });
    const rib = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(panel.collar), 96, 0.55, 10, false), ribMat);
    rib.castShadow = q.shadows;

    const group = new THREE.Group();
    group.add(base, pr.mesh, rib);
    if (side === "back") group.rotation.y = Math.PI;
    root.add(group);

    fabric.push(baseMat);
    trims.push(ribMat);
    disposables.push(panel.geometry, rib.geometry, tex, normalTex, baseMat, ribMat, pr.printTex, pr.guideTex, pr.printMat);
    parts[side] = { group, meshes: [base, pr.mesh], rib, panel };
    rigs[side] = { base, cmToUv, toCm, ...pr, detail: { canvas, tex, panel } };
  }

  const b = parts.front.panel.bounds;
  const D = (b.x1 - b.x0) / 2 + 6;
  return {
    root,
    rigs,
    fabric,
    trims,
    threads: [],
    flatten(t) {
      for (const side of SIDES) {
        const p = parts[side];
        for (const m of p.meshes) m.morphTargetInfluences![0] = t;
        p.rib.scale.z = Math.max(0.001, 1 - t);
        p.group.position.x = (side === "front" ? -D : D) * t;
        if (side === "back") p.group.rotation.y = Math.PI * (1 - t);
      }
    },
    flatView(focus) {
      const view = (side: SideId): FlatView => {
        const pb = parts[side].panel.bounds;
        const cx = (pb.x0 + pb.x1) / 2;
        return {
          center: new THREE.Vector3((side === "front" ? -D : D) + cx, parts[side].panel.yOffset - (pb.y0 + pb.y1) / 2, 0),
          w: pb.x1 - pb.x0,
          h: pb.y1 - pb.y0,
        };
      };
      if (focus !== "all") return view(focus);
      const f = view("front"), k = view("back");
      const x0 = Math.min(f.center.x - f.w / 2, k.center.x - k.w / 2), x1 = Math.max(f.center.x + f.w / 2, k.center.x + k.w / 2);
      const y0 = Math.min(f.center.y - f.h / 2, k.center.y - k.h / 2), y1 = Math.max(f.center.y + f.h / 2, k.center.y + k.h / 2);
      return { center: new THREE.Vector3((x0 + x1) / 2, (y0 + y1) / 2, 0), w: x1 - x0, h: y1 - y0 };
    },
    dispose: () => disposables.forEach((d) => d.dispose()),
  };
}

/**
 * A garment exported from CLO3D (glTF). CLO writes each pattern piece's UVs in flat-pattern millimetres,
 * so print placement in cm maps straight onto the real pattern, and laying the garment flat is just moving
 * every vertex to its UV position: the 2D view is the actual sewing pattern.
 */
function buildModel(gltf: GLTF, fit: FitId, size: SizeId, q: Quality, guideOpacity: { value: number }): Built {
  const m = FITS[fit].measures;
  const k = m[size].width / m.M.width, kl = m[size].length / m.M.length;
  const model = gltf.scene.clone(true);
  model.scale.set(100 * k, 100 * kl, 100 * k); // metres to cm, graded from the M pattern
  const c = sewnBox(model).getCenter(new THREE.Vector3());
  model.position.set(-c.x, -c.y + 2, -c.z);

  const fabric: THREE.MeshPhysicalMaterial[] = [];
  const trims: THREE.MeshPhysicalMaterial[] = [];
  const threads: THREE.MeshStandardMaterial[] = [];
  const pieces: THREE.Mesh[] = [];

  model.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const orig = mesh.material as THREE.MeshStandardMaterial;
    if (orig.transparent) {
      // Topstitching: thin strips with a dashed texture. Keep it, tint it, fade it out when laid flat.
      const t = orig.clone();
      t.userData.opacity = t.opacity;
      mesh.material = t;
      threads.push(t);
      return;
    }
    mesh.material = fabricMaterial(orig.normalMap);
    mesh.castShadow = mesh.receiveShadow = q.shadows;
    pieces.push(mesh);
  });

  const count = (mesh: THREE.Mesh) => mesh.geometry.attributes.position.count;
  const big = [...pieces].sort((a, b) => count(b) - count(a));
  const centre = (mesh: THREE.Mesh) => localBox(mesh).getCenter(new THREE.Vector3());
  const [front, back] = centre(big[0]).z > centre(big[1]).z ? [big[0], big[1]] : [big[1], big[0]];
  for (const piece of pieces) {
    const mat = piece.material as THREE.MeshPhysicalMaterial;
    // Front, back and the two sleeves are fabric; anything smaller (the collar rib) is a trim.
    (big.indexOf(piece) < 4 ? fabric : trims).push(mat);
  }

  // Flat layout in the model's own metres, like a pattern sheet: front and back side by side, each sleeve
  // under its side of the body, and trims (the collar) laid horizontally in a row underneath.
  const all = new THREE.Box3();
  for (const p of pieces) all.union(localBox(p));
  const g = all.getCenter(new THREE.Vector3());
  const uvBox = (mesh: THREE.Mesh) => {
    const uv = mesh.geometry.attributes.uv;
    let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
    for (let i = 0; i < uv.count; i++) {
      u0 = Math.min(u0, uv.getX(i)); u1 = Math.max(u1, uv.getX(i));
      v0 = Math.min(v0, uv.getY(i)); v1 = Math.max(v1, uv.getY(i));
    }
    return { u0, u1, v0, v1 };
  };
  const boxes = new Map<THREE.Mesh, ReturnType<typeof uvBox>>();
  for (const p of pieces) boxes.set(p, uvBox(p));
  const dims = (p: THREE.Mesh) => {
    const b = boxes.get(p)!;
    return { w: (b.u1 - b.u0) / 1000, h: (b.v1 - b.v0) / 1000 };
  };
  const GAP = 0.06;
  const slot = new Map<THREE.Mesh, { at: THREE.Vector3; rot: boolean; w: number; h: number }>();
  const fd = dims(front), bd = dims(back);
  const col = Math.max(fd.w, bd.w) / 2 + GAP / 2;
  slot.set(front, { at: new THREE.Vector3(g.x - col, g.y, g.z), rot: false, ...fd });
  slot.set(back, { at: new THREE.Vector3(g.x + col, g.y, g.z), rot: false, ...bd });
  let rowY = g.y - Math.max(fd.h, bd.h) / 2 - GAP;
  const sleeves = big.slice(2, 4);
  if (sleeves.length) {
    const sh = Math.max(...sleeves.map((p) => dims(p).h));
    for (const p of sleeves) slot.set(p, { at: new THREE.Vector3(g.x + (centre(p).x < g.x ? -col : col), rowY - sh / 2, g.z), rot: false, ...dims(p) });
    rowY -= sh + GAP;
  }
  const trimPieces = big.slice(4).map((p) => {
    const d = dims(p);
    const rot = d.h > d.w;
    return { p, rot, w: rot ? d.h : d.w, h: rot ? d.w : d.h };
  });
  if (trimPieces.length) {
    const rowW = trimPieces.reduce((n, t) => n + t.w, 0) + GAP * (trimPieces.length - 1);
    const th = Math.max(...trimPieces.map((t) => t.h));
    let x = g.x - rowW / 2;
    for (const t of trimPieces) {
      slot.set(t.p, { at: new THREE.Vector3(x + t.w / 2, rowY - th / 2, g.z), rot: t.rot, w: t.w, h: t.h });
      x += t.w + GAP;
    }
  }
  const layout = new THREE.Box3();
  for (const sl of slot.values()) {
    layout.expandByPoint(new THREE.Vector3(sl.at.x - sl.w / 2, sl.at.y - sl.h / 2, sl.at.z));
    layout.expandByPoint(new THREE.Vector3(sl.at.x + sl.w / 2, sl.at.y + sl.h / 2, sl.at.z));
  }

  const morphed: THREE.Mesh[] = [];
  for (const p of pieces) {
    const geo = p.geometry;
    // Geometry is shared with the cached model, so the flat target is computed once per piece.
    if (!geo.morphAttributes.position) {
      const uv = geo.attributes.uv;
      const box = boxes.get(p)!;
      const sl = slot.get(p)!;
      const cu = (box.u0 + box.u1) / 2, cv = (box.v0 + box.v1) / 2;
      const flat = new Float32Array(uv.count * 3);
      const nrm = new Float32Array(uv.count * 3);
      for (let i = 0; i < uv.count; i++) {
        const du = (uv.getX(i) - cu) / 1000, dv = (uv.getY(i) - cv) / 1000;
        // A quarter turn (not a mirror) keeps long trims right side up.
        flat[i * 3] = sl.at.x + (sl.rot ? dv : du);
        flat[i * 3 + 1] = sl.at.y + (sl.rot ? du : -dv);
        flat[i * 3 + 2] = sl.at.z;
        nrm[i * 3 + 2] = 1;
      }
      // Sleeves and trims may lie wrong side up; mirror them so their outside faces the camera.
      if (p !== front && p !== back && signedArea(geo, flat) < 0) {
        for (let i = 0; i < uv.count; i++) flat[i * 3] = 2 * sl.at.x - flat[i * 3];
      }
      geo.morphAttributes.position = [new THREE.BufferAttribute(flat, 3)];
      geo.morphAttributes.normal = [new THREE.BufferAttribute(nrm, 3)];
      // Recompute bounds so they include the flat layout: raycasts (2D dragging) and culling use them.
      geo.boundingSphere = null;
      geo.boundingBox = null;
    }
    p.updateMorphTargets();
    morphed.push(p);
  }

  const disposables: { dispose: () => void }[] = [...fabric, ...trims, ...threads];
  const rigs = {} as Record<SideId, SideRig>;
  for (const [side, mesh] of [["front", front], ["back", back]] as const) {
    const { u0, u1, v0 } = boxes.get(mesh)!;
    const uc = (u0 + u1) / 2;
    const cmToUv = (x: number, y: number): [number, number] => [uc + x * 10, v0 + y * 10];
    const toCm = (u: number, v: number): [number, number] => [(u - uc) / 10, (v - v0) / 10];
    const pr = printLayer(mesh.geometry, printArea(fit, side), cmToUv, (mesh.material as THREE.MeshPhysicalMaterial).normalMap, q, guideOpacity);
    mesh.add(pr.mesh);
    pr.mesh.updateMorphTargets();
    morphed.push(pr.mesh);
    disposables.push(pr.printTex, pr.guideTex, pr.printMat);
    rigs[side] = { base: mesh, cmToUv, toCm, ...pr };
  }

  return {
    root: model,
    rigs,
    fabric,
    trims,
    threads,
    flatten(t) {
      for (const mesh of morphed) mesh.morphTargetInfluences![0] = t;
      const fade = 1 - Math.min(1, t * 3);
      for (const th of threads) {
        th.opacity = th.userData.opacity * fade;
        th.visible = fade > 0.01;
      }
    },
    flatView(focus) {
      model.updateMatrixWorld(true);
      const toWorld = (v: THREE.Vector3) => model.localToWorld(v.clone());
      if (focus === "all") {
        const a = toWorld(layout.min), b = toWorld(layout.max);
        return { center: a.clone().add(b).multiplyScalar(0.5), w: Math.abs(b.x - a.x), h: Math.abs(b.y - a.y) };
      }
      const sl = slot.get(focus === "front" ? front : back)!;
      return { center: toWorld(sl.at), w: sl.w * model.scale.x, h: sl.h * model.scale.y };
    },
    // Geometry and source textures belong to the cached model, so only our own materials go.
    dispose: () => disposables.forEach((d) => d.dispose()),
  };
}

/**
 * Bounds of the sewn garment. three.js folds morph targets into geometry bounds, which would count the
 * flat pattern layout too, so this reads the base positions directly.
 */
function sewnBox(root: THREE.Object3D) {
  const box = new THREE.Box3();
  const piece = new THREE.Box3();
  root.updateMatrixWorld(true);
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || !mesh.geometry.attributes.position) return;
    piece.setFromBufferAttribute(mesh.geometry.attributes.position as THREE.BufferAttribute).applyMatrix4(mesh.matrixWorld);
    box.union(piece);
  });
  return box;
}

const localBox = (mesh: THREE.Mesh) => new THREE.Box3().setFromBufferAttribute(mesh.geometry.attributes.position as THREE.BufferAttribute);

function signedArea(geo: THREE.BufferGeometry, flat: Float32Array) {
  const idx = geo.index;
  const n = idx ? idx.count : flat.length / 3;
  let area = 0;
  for (let i = 0; i < n; i += 3) {
    const a = idx ? idx.getX(i) : i, b = idx ? idx.getX(i + 1) : i + 1, c = idx ? idx.getX(i + 2) : i + 2;
    area += (flat[b * 3] - flat[a * 3]) * (flat[c * 3 + 1] - flat[a * 3 + 1]) - (flat[c * 3] - flat[a * 3]) * (flat[b * 3 + 1] - flat[a * 3 + 1]);
  }
  return area;
}

type CamPose = { pos: THREE.Vector3; target: THREE.Vector3 };

type Drag = { side: SideId; id: string; dx: number; dy: number; pointer: number; x: number; y: number; moved: boolean };

type State = {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  controls: OrbitControls;
  garment: THREE.Group;
  floor: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  knit: THREE.DataTexture;
  q: Quality;
  built: Built | null;
  rigs: Partial<Record<SideId, SideRig>>;
  buildToken: number;
  fitKey: string;
  distance: number;
  targetAzimuth: number | null;
  dirty: boolean;
  needsRender: boolean;
  recording: boolean;
  /** 2D/3D: current unfold amount (0..1), where the 3D camera was, and the smoothed 2D camera. */
  flat: number;
  from3d: CamPose | null;
  cam2d: CamPose | null;
  /** An animated camera move (2D framing, zoom buttons); any user gesture cancels it. */
  camTween: CamPose | null;
  /** The whole flat pattern, for pan limits. */
  allView: FlatView | null;
  /** Guides: shared shader uniform, when the user last touched a layer, live drag and hover. */
  guideOpacity: { value: number };
  lastActivity: number;
  drag: Drag | null;
  hovering: boolean;
  lastSelected: Layer | null;
};

export default function TeeViewer(props: Props) {
  const host = useRef<HTMLDivElement>(null);
  const live = useRef(props);
  const [loading, setLoading] = useState(false);
  useLayoutEffect(() => {
    live.current = props;
  });
  const S = useRef<State | null>(null);

  // --- Scene set-up, once. ---
  useEffect(() => {
    const el = host.current!;
    const q = quality();
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
    renderer.setPixelRatio(q.dpr);
    renderer.toneMapping = THREE.NeutralToneMapping;
    renderer.toneMappingExposure = 1.02;
    renderer.shadowMap.enabled = q.shadows;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.domElement.style.touchAction = "none";
    renderer.domElement.style.display = "block";
    el.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    scene.environmentIntensity = 0.55;

    scene.add(new THREE.HemisphereLight(0xffffff, 0xd9d2c3, 0.55));
    const key = new THREE.DirectionalLight(0xfff3e6, 2.1);
    key.position.set(-70, 100, 120);
    if (q.shadows) {
      key.castShadow = true;
      key.shadow.mapSize.set(2048, 2048);
      const sc = key.shadow.camera;
      sc.left = sc.bottom = -80;
      sc.right = sc.top = 80;
      sc.near = 10;
      sc.far = 400;
      key.shadow.bias = -0.0004;
      key.shadow.normalBias = 0.8;
      key.shadow.radius = 5;
    }
    scene.add(key);
    const rim = new THREE.DirectionalLight(0xffffff, 0.9);
    rim.position.set(80, 50, -120);
    scene.add(rim);
    const fill = new THREE.DirectionalLight(0xffffff, 0.35);
    fill.position.set(90, -10, 80);
    scene.add(fill);

    const camera = new THREE.PerspectiveCamera(26, 1, 1, 3000);
    camera.position.set(0, 8, 240);
    const garment = new THREE.Group();
    scene.add(garment);
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.MeshBasicMaterial({ map: contactShadowTexture(), transparent: true, depthWrite: false }),
    );
    floor.rotation.x = -Math.PI / 2;
    scene.add(floor);

    // --- Pointer: our handler is registered before OrbitControls', so a layer drag can switch orbiting off first. ---
    const raycaster = new THREE.Raycaster();
    const ndc = new THREE.Vector2();
    let tap: { x: number; y: number; side: SideId | null } | null = null;

    const hit = (e: PointerEvent, only?: SideId) => {
      const s = S.current;
      if (!s?.built) return null;
      const r = renderer.domElement.getBoundingClientRect();
      ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      raycaster.setFromCamera(ndc, camera);
      const sides = (only ? [only] : SIDES).filter((k) => s.rigs[k]);
      const h = raycaster.intersectObjects(sides.map((k) => s.rigs[k]!.base), false)[0];
      if (!h?.uv) return null;
      const side = sides.find((k) => s.rigs[k]!.base === h.object)!;
      const [x, y] = s.rigs[side]!.toCm(h.uv.x, h.uv.y);
      return { side, x, y };
    };

    const layerAt = (side: SideId, x: number, y: number) => {
      const layers = live.current.design.sides[side];
      // A little slack around the box: fingers are bigger than cursors.
      const pad = window.matchMedia("(pointer: coarse)").matches ? 1.5 : 0.6;
      for (let i = layers.length - 1; i >= 0; i--) {
        const l = layers[i];
        const r = (-l.rot * Math.PI) / 180;
        const dx = x - l.x, dy = y - l.y;
        const lx = dx * Math.cos(r) - dy * Math.sin(r), ly = dx * Math.sin(r) + dy * Math.cos(r);
        if (Math.abs(lx) <= l.w / 2 + pad && Math.abs(ly) <= layerHeight(l) / 2 + pad) return l;
      }
      return null;
    };

    const onDown = (e: PointerEvent) => {
      const s = S.current;
      if (!s || !live.current.interactive || e.button !== 0) return;
      const h = hit(e);
      const l = h && layerAt(h.side, h.x, h.y);
      if (!h || !l) {
        tap = { x: e.clientX, y: e.clientY, side: h?.side ?? null };
        return;
      }
      live.current.onSelect?.(h.side, l.id);
      s.drag = { side: h.side, id: l.id, dx: h.x - l.x, dy: h.y - l.y, pointer: e.pointerId, x: l.x, y: l.y, moved: false };
      s.lastActivity = performance.now();
      controls.enabled = false;
      renderer.domElement.setPointerCapture(e.pointerId);
      renderer.domElement.style.cursor = "grabbing";
    };
    let hoverQueued = false;
    const onMove = (e: PointerEvent) => {
      const s = S.current;
      if (!s || !live.current.interactive) return;
      const d = s.drag;
      if (d && e.pointerId === d.pointer) {
        const h = hit(e, d.side);
        if (!h) return;
        const area = printArea(live.current.design.fit, d.side);
        d.x = Math.round(Math.min(area.x1, Math.max(area.x0, h.x - d.dx)) * 10) / 10;
        d.y = Math.round(Math.min(area.y1, Math.max(area.y0, h.y - d.dy)) * 10) / 10;
        d.moved = true;
        // The move stays inside the viewer until release: no React re-render per pointer event.
        s.dirty = true;
        return;
      }
      if (e.pointerType === "mouse" && !e.buttons && !hoverQueued) {
        // Hover hit-testing at most once per frame.
        hoverQueued = true;
        requestAnimationFrame(() => {
          hoverQueued = false;
          const h = hit(e);
          const over = !!(h && layerAt(h.side, h.x, h.y));
          if (over !== s.hovering) s.needsRender = true;
          s.hovering = over;
          renderer.domElement.style.cursor = over ? "grab" : "";
        });
      }
    };
    const onUp = (e: PointerEvent) => {
      const s = S.current;
      if (!s) return;
      const d = s.drag;
      if (d && e.pointerId === d.pointer) {
        if (d.moved) live.current.onMove?.(d.side, d.id, d.x, d.y);
        s.drag = null;
        s.dirty = true;
        s.lastActivity = performance.now();
        controls.enabled = s.flat === 0 || s.flat === 1;
        renderer.domElement.style.cursor = "";
        return;
      }
      // A tap off the artwork (not an orbit drag) lets go of the selection.
      if (tap && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) < 6 && live.current.selectedId) {
        live.current.onSelect?.(tap.side ?? live.current.side ?? "front", null);
      }
      tap = null;
    };
    const onLeave = () => {
      const s = S.current;
      if (s?.hovering) {
        s.hovering = false;
        s.needsRender = true;
      }
    };
    renderer.domElement.addEventListener("pointerdown", onDown);
    renderer.domElement.addEventListener("pointermove", onMove);
    renderer.domElement.addEventListener("pointerup", onUp);
    renderer.domElement.addEventListener("pointercancel", onUp);
    renderer.domElement.addEventListener("pointerleave", onLeave);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.enablePan = false;
    controls.minPolarAngle = Math.PI * 0.28;
    controls.maxPolarAngle = Math.PI * 0.62;
    controls.autoRotateSpeed = 2.4;
    controls.target.copy(TARGET);
    if (live.current.locked) {
      controls.enabled = false;
      renderer.domElement.style.touchAction = "pan-y";
    }
    // Touches outside the canvas (the settings panel on phones) must never turn the garment.
    // OrbitControls listens for moves on the whole document once a gesture starts and steers with
    // whatever pointer moved; and if a lift goes missing (iOS drops some), it keeps listening for good.
    // So: only pointers it is tracking may steer, and a fresh first touch anywhere clears stale ones.
    type OrbitInternals = {
      _pointers: number[];
      _pointerPositions: Record<number, unknown>;
      _onPointerMove: (e: PointerEvent) => void;
      _onPointerUp: (e: PointerEvent) => void;
      state: number;
    };
    const orbit = controls as unknown as OrbitInternals;
    const steer = orbit._onPointerMove;
    orbit._onPointerMove = (e) => {
      if (orbit._pointers.includes(e.pointerId)) steer(e);
    };
    const doc = renderer.domElement.ownerDocument;
    const clearStale = (e: PointerEvent) => {
      if (!e.isPrimary || !orbit._pointers.length) return;
      for (const id of orbit._pointers) {
        try {
          renderer.domElement.releasePointerCapture(id);
        } catch {}
      }
      orbit._pointers.length = 0;
      orbit._pointerPositions = {};
      orbit.state = -1;
      doc.removeEventListener("pointermove", orbit._onPointerMove);
      doc.removeEventListener("pointerup", orbit._onPointerUp);
      controls.dispatchEvent({ type: "end" });
    };
    doc.addEventListener("pointerdown", clearStale, true);

    controls.addEventListener("start", () => {
      if (!S.current) return;
      S.current.targetAzimuth = null;
      S.current.camTween = null;
    });

    S.current = {
      renderer,
      scene,
      camera,
      controls,
      garment,
      floor,
      knit: fabricNormalMap(),
      q,
      built: null,
      rigs: {},
      buildToken: 0,
      fitKey: "",
      distance: 240,
      targetAzimuth: AZIMUTH[live.current.view],
      dirty: true,
      needsRender: true,
      recording: false,
      flat: live.current.mode === "2d" ? 1 : 0,
      from3d: null,
      cam2d: null,
      camTween: null,
      allView: null,
      guideOpacity: { value: 0 },
      lastActivity: 0,
      drag: null,
      hovering: false,
      lastSelected: null,
    };

    const resize = () => {
      const w = el.clientWidth, h = el.clientHeight;
      if (!w || !h) return;
      renderer.setSize(w, h);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      frame();
      if (S.current?.flat === 1) configure("2d");
      if (S.current) S.current.needsRender = true;
    };
    const ro = new ResizeObserver(resize);
    ro.observe(el);

    const timer = new THREE.Timer();
    const loop = (time: number) => {
      const s = S.current!;
      timer.update(time);
      const dt = Math.min(timer.getDelta(), 0.1);
      if (s.recording) return;
      let moving = false;
      const L = live.current;

      // 2D/3D unfold. The camera is scripted while the garment unfolds; at either end the orbit controls take
      // over, set up to orbit the garment (3D) or to pan and zoom across the flat pattern (2D).
      const goal = L.mode === "2d" ? 1 : 0;
      if (s.flat !== goal && s.built) {
        if (s.flat === 0) {
          s.from3d = { pos: camera.position.clone(), target: controls.target.clone() };
          s.cam2d = fitView(L.focus ?? "front");
        } else if (s.flat === 1) {
          s.from3d ??= { pos: TARGET.clone().add(new THREE.Vector3(0, 0, s.distance)), target: TARGET.clone() };
          s.cam2d = { pos: camera.position.clone(), target: controls.target.clone() };
        }
        s.camTween = null;
        controls.enabled = false;
        s.flat += (goal - s.flat) * Math.min(1, dt * 4.2);
        if (Math.abs(goal - s.flat) < 0.002) s.flat = goal;
        const e = smooth(s.flat);
        s.built.flatten(e);
        s.floor.material.opacity = 1 - e;
        camera.position.lerpVectors(s.from3d!.pos, s.cam2d!.pos, e);
        controls.target.lerpVectors(s.from3d!.target, s.cam2d!.target, e);
        camera.lookAt(controls.target);
        if (s.flat === goal) {
          if (goal === 0) {
            camera.position.copy(s.from3d!.pos);
            controls.target.copy(s.from3d!.target);
            s.from3d = null;
          }
          s.cam2d = null;
          configure(goal === 1 ? "2d" : "3d");
          controls.enabled = !s.drag;
        }
        moving = true;
      } else {
        if (s.camTween) {
          const k = Math.min(1, dt * 7);
          camera.position.lerp(s.camTween.pos, k);
          controls.target.lerp(s.camTween.target, k);
          if (camera.position.distanceToSquared(s.camTween.pos) < 0.01 && controls.target.distanceToSquared(s.camTween.target) < 0.01) s.camTween = null;
          moving = true;
        }
        if (s.flat === 0 && s.targetAzimuth !== null) {
          const off = camera.position.clone().sub(controls.target);
          const sph = new THREE.Spherical().setFromVector3(off);
          let d = s.targetAzimuth - sph.theta;
          d = Math.atan2(Math.sin(d), Math.cos(d));
          const polarGoal = Math.PI / 2 - 0.06;
          if (Math.abs(d) < 0.002 && Math.abs(sph.phi - polarGoal) < 0.002) s.targetAzimuth = null;
          else {
            sph.theta += d * Math.min(1, dt * 7);
            sph.phi += (polarGoal - sph.phi) * Math.min(1, dt * 7);
            off.setFromSpherical(sph);
            camera.position.copy(controls.target).add(off);
            moving = true;
          }
        }
        controls.autoRotate = s.flat === 0 && !!L.autoRotate && s.targetAzimuth === null;
        if (controls.update(dt)) moving = true;
        // Keep the pattern in view: the point under the screen centre can't leave the layout.
        const a = s.flat === 1 ? s.allView : null;
        if (a) {
          const t = controls.target;
          const cx = THREE.MathUtils.clamp(t.x, a.center.x - a.w / 2, a.center.x + a.w / 2);
          const cy = THREE.MathUtils.clamp(t.y, a.center.y - a.h / 2, a.center.y + a.h / 2);
          if (cx !== t.x || cy !== t.y) {
            camera.position.x += cx - t.x;
            camera.position.y += cy - t.y;
            t.x = cx;
            t.y = cy;
          }
        }
      }

      // Guides: in while working on a layer, then a slow fade out.
      const active =
        !!L.guides && !!L.interactive && !!L.selectedId && (!!s.drag || s.hovering || performance.now() - s.lastActivity < GUIDE_HOLD_MS);
      const go = s.guideOpacity;
      const target = active ? 1 : 0;
      if (go.value !== target) {
        go.value += (target - go.value) * Math.min(1, dt * (active ? 14 : 3.2));
        if (Math.abs(go.value - target) < 0.004) go.value = target;
        moving = true;
      }

      if (s.dirty) {
        s.dirty = false;
        paint();
        moving = true;
      }
      if (moving || s.needsRender) {
        s.needsRender = false;
        renderer.render(scene, camera);
      }
    };

    // Only run while on screen (the landing hero scrolls away; background tabs stop on their own).
    const io = new IntersectionObserver(([entry]) => {
      renderer.setAnimationLoop(entry.isIntersecting ? loop : null);
      if (entry.isIntersecting && S.current) S.current.needsRender = true;
    });
    io.observe(el);

    return () => {
      io.disconnect();
      renderer.setAnimationLoop(null);
      ro.disconnect();
      doc.removeEventListener("pointerdown", clearStale, true);
      controls.dispose();
      S.current?.built?.dispose();
      S.current?.knit.dispose();
      envTex.dispose();
      pmrem.dispose();
      renderer.dispose();
      renderer.domElement.remove();
      S.current = null;
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps -- set up once; helpers read live state through refs

  /** Frames the 3D garment for the current canvas aspect. Leaves the camera alone while flat, unless forced. */
  function frame(pad = 1, force = false) {
    const s = S.current;
    if (!s?.built) return;
    const size = sewnBox(s.built.root).getSize(new THREE.Vector3());
    const w = size.x + 14 * pad, h = size.y + 22 * pad;
    const v = THREE.MathUtils.degToRad(s.camera.fov) / 2;
    const dist = Math.max(h / 2 / Math.tan(v), w / 2 / (Math.tan(v) * s.camera.aspect)) + 15 * pad;
    s.distance = dist;
    if (s.flat === 0) configure("3d");
    if (s.flat > 0 && !force) return;
    const off = s.camera.position.clone().sub(TARGET).setLength(dist);
    s.camera.position.copy(TARGET).add(off);
    s.camera.updateProjectionMatrix();
  }

  /** Orbit controls for each mode: orbit + zoom in 3D; pan + zoom-to-cursor (pinch on phones) in 2D. */
  function configure(mode: Mode) {
    const s = S.current;
    if (!s) return;
    const c = s.controls;
    if (mode === "2d") {
      c.enableRotate = false;
      c.enablePan = true;
      c.screenSpacePanning = true;
      c.zoomToCursor = true;
      c.mouseButtons = { LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN };
      c.touches = { ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_PAN };
      // From a close look at the print (about 13 cm of fabric on screen) out to a bit past the whole pattern.
      c.minDistance = 28;
      c.maxDistance = s.built ? fitView("all").pos.distanceTo(fitView("all").target) * 1.4 : 600;
    } else {
      c.enableRotate = true;
      c.enablePan = false;
      c.zoomToCursor = false;
      c.mouseButtons = { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.ROTATE };
      c.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };
      c.minDistance = s.distance * 0.42;
      c.maxDistance = s.distance * 1.3;
    }
  }

  /** Camera pose that frames the flat pattern, or one piece of it, straight on. */
  function fitView(focus: Focus2D): CamPose {
    const s = S.current!;
    const ft = s.built!.flatView(focus);
    const v = THREE.MathUtils.degToRad(s.camera.fov) / 2;
    const m = focus === "all" ? 1.22 : 1.3;
    const dist = Math.max((ft.h * m) / 2 / Math.tan(v), (ft.w * m) / 2 / (Math.tan(v) * s.camera.aspect));
    return { pos: ft.center.clone().add(new THREE.Vector3(0, 0, dist)), target: ft.center.clone() };
  }

  function install(built: Built) {
    const s = S.current;
    if (!s) return built.dispose();
    if (s.built) {
      s.built.root.removeFromParent();
      s.built.dispose();
    }
    s.built = built;
    s.rigs = built.rigs;
    s.garment.add(built.root);
    built.flatten(smooth(s.flat));
    const box = sewnBox(built.root);
    s.floor.position.y = box.min.y - 7;
    s.floor.scale.set((box.max.x - box.min.x) * 0.9, 34, 1);
    s.floor.material.opacity = 1 - smooth(s.flat);
    s.allView = built.flatView("all");
    frame();
    if (s.flat === 1) {
      const v = fitView(live.current.focus ?? "front");
      s.camera.position.copy(v.pos);
      s.controls.target.copy(v.target);
      s.camera.lookAt(v.target);
      configure("2d");
    }
    s.dirty = true;
    setLoading(false);
  }

  /** Builds the garment for the current fit and size: a CLO model when the fit has one, else generated. */
  function rebuild() {
    const s = S.current;
    if (!s) return;
    const { design, size } = live.current;
    const key = `${design.fit}:${size}`;
    if (key === s.fitKey) return;
    s.fitKey = key;
    const token = ++s.buildToken;
    const url = FITS[design.fit].model;
    if (!url) return install(buildProcedural(design.fit, size, s.knit, s.q, s.guideOpacity));
    setLoading(true);
    loadModel(url)
      .then((gltf) => {
        if (S.current && S.current.buildToken === token) install(buildModel(gltf, design.fit, size, s.q, s.guideOpacity));
      })
      .catch((err) => {
        console.error("Couldn't load the garment model, using the generated tee", err);
        if (S.current && S.current.buildToken === token) install(buildProcedural(design.fit, size, s.knit, s.q, s.guideOpacity));
      });
  }

  /** Layers for a side, with an in-progress drag applied. */
  function layersFor(side: SideId): Layer[] {
    const s = S.current!;
    const ls = live.current.design.sides[side];
    const d = s.drag;
    return d && d.side === side && d.moved ? ls.map((l) => (l.id === d.id ? { ...l, x: d.x, y: d.y } : l)) : ls;
  }

  /** Applies colour and fabric, repaints details, prints and guides where they changed. */
  function paint() {
    const s = S.current;
    if (!s?.built) return;
    const { design, images, families, selectedId } = live.current;
    const color = colorById(design.color);
    const c = new THREE.Color(color.hex);
    const look = {
      jersey30: { rough: 0.9, sheen: 0.5, normal: 0.22 },
      jersey20: { rough: 0.92, sheen: 0.55, normal: 0.3 },
      heavy: { rough: 0.95, sheen: 0.45, normal: 0.45 },
      pima: { rough: 0.86, sheen: 0.85, normal: 0.2 },
      dryfit: { rough: 0.6, sheen: 0.3, normal: 0.14 },
    }[FABRICS[design.fabric].id];
    const ink = { dtf: 0.48, serigrafia: 0.66, bordado: 0.42, sublimacion: look.rough }[design.technique];
    const sheenColor = c.clone().lerp(new THREE.Color(0xffffff), color.light ? 0.5 : 0.18);

    for (const m of s.built.fabric) {
      m.color.copy(c);
      m.roughness = look.rough;
      // Sheen is the soft fuzz of cotton; on dark garments it washes black out to grey, so keep it low there.
      m.sheen = color.light ? look.sheen : look.sheen * 0.35;
      m.sheenColor.copy(sheenColor);
      m.normalScale.setScalar(look.normal);
    }
    for (const m of s.built.trims) {
      m.color.copy(c).multiplyScalar(color.light ? 0.94 : 1.12);
      m.roughness = 0.95;
      m.sheen = color.light ? 0.5 : 0.2;
      m.sheenColor.copy(sheenColor);
    }
    // Tone-on-tone thread, a touch darker on light garments and lighter on dark ones.
    for (const m of s.built.threads) m.color.copy(c).multiplyScalar(color.light ? 0.78 : 1.6);

    for (const side of SIDES) {
      const rig = s.rigs[side];
      if (!rig) continue;
      rig.printMat.roughness = ink;
      rig.printMat.normalScale.setScalar(design.technique === "bordado" ? look.normal * 2.2 : look.normal * 0.8);

      const d = rig.detail;
      const detailKey = `${s.fitKey}:${color.id}`;
      if (d && d.key !== detailKey) {
        paintDetail(d.canvas, d.panel.bounds, d.panel.outline, { heather: !!color.heather, dark: !color.light });
        d.tex.needsUpdate = true;
        d.key = detailKey;
      }

      const layers = layersFor(side);
      const area = printArea(design.fit, side);
      const printKey: Record<string, unknown> = { layers, images, families, technique: design.technique, fit: design.fit };
      if (changed(rig.printKey, printKey)) {
        paintPrint(rig.printCanvas, area, layers, images, { technique: design.technique, families });
        rig.printTex.needsUpdate = true;
        rig.printKey = printKey;
      }
      const selected = layers.find((l) => l.id === selectedId) ?? null;
      const guideKey: Record<string, unknown> = { selected, fit: design.fit };
      if (live.current.guides && changed(rig.guideKey, guideKey)) {
        paintGuides(rig.guideCanvas, area, selected);
        rig.guideTex.needsUpdate = true;
        rig.guideKey = guideKey;
      }
    }
  }

  // Rebuild on fit or size, repaint on anything visual.
  useEffect(() => {
    rebuild();
  }, [props.design.fit, props.size]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const s = S.current;
    if (!s) return;
    s.dirty = true;
    // Touching the selected layer (select, resize, rotate, retype) brings the guides back.
    const sel = props.selectedId ? (SIDES.flatMap((k) => props.design.sides[k]).find((l) => l.id === props.selectedId) ?? null) : null;
    if (sel !== s.lastSelected) {
      s.lastSelected = sel;
      if (sel) s.lastActivity = performance.now();
    }
  }, [props.design, props.images, props.selectedId, props.guides, props.families]);

  useEffect(() => {
    const s = S.current;
    if (!s) return;
    s.targetAzimuth = AZIMUTH[props.view];
    s.needsRender = true;
  }, [props.view, props.viewNonce]);

  useEffect(() => {
    if (S.current) S.current.needsRender = true;
  }, [props.mode, props.side, props.autoRotate, props.backdrop]);

  // Re-frame the 2D view: glide there when settled, or retarget the unfold if it's still running.
  useEffect(() => {
    const s = S.current;
    if (!s?.built || props.mode !== "2d") return;
    const v = fitView(props.focus ?? "front");
    if (s.flat === 1) s.camTween = v;
    else if (s.cam2d) s.cam2d = v;
    s.needsRender = true;
  }, [props.focus, props.focusNonce]); // eslint-disable-line react-hooks/exhaustive-deps

  /** Points the camera at a 3D view immediately (for stills and recordings). */
  function snapTo(view: View) {
    const s = S.current!;
    const off = new THREE.Vector3().setFromSpherical(new THREE.Spherical(s.distance, Math.PI / 2 - 0.06, AZIMUTH[view]));
    s.camera.position.copy(TARGET).add(off);
    s.camera.lookAt(TARGET);
  }

  /** Exports always show the sewn garment with no guides: fold it up, run `fn`, then put everything back. */
  async function asSewn<T>(fn: () => T | Promise<T>): Promise<T> {
    const s = S.current!;
    const prev = { flat: s.flat, guides: s.guideOpacity.value, pos: s.camera.position.clone(), target: s.controls.target.clone() };
    s.recording = true;
    s.built?.flatten(0);
    s.floor.material.opacity = 1;
    s.guideOpacity.value = 0;
    try {
      return await fn();
    } finally {
      s.built?.flatten(smooth(prev.flat));
      s.floor.material.opacity = 1 - smooth(prev.flat);
      s.guideOpacity.value = prev.guides;
      s.camera.position.copy(prev.pos);
      s.controls.target.copy(prev.target);
      s.camera.lookAt(prev.target);
      s.recording = false;
      s.needsRender = true;
    }
  }

  useImperativeHandle(props.ref, () => ({
    zoom(factor) {
      const s = S.current;
      if (!s?.built || (s.flat !== 0 && s.flat !== 1)) return;
      const c = s.controls;
      const from = s.camTween ?? { pos: s.camera.position, target: c.target };
      const dir = from.pos.clone().sub(from.target);
      const d = THREE.MathUtils.clamp(dir.length() * factor, c.minDistance, c.maxDistance);
      s.camTween = { pos: from.target.clone().add(dir.setLength(d)), target: from.target.clone() };
      s.needsRender = true;
    },

    async snapshot(view, opts = {}) {
      const s = S.current;
      if (!s?.built) return null;
      const W = opts.width ?? 1500, H = opts.height ?? 1875;
      const { renderer, camera, scene } = s;
      const out = document.createElement("canvas");
      out.width = W;
      out.height = H;
      await asSewn(() => {
        const prevSize = renderer.getSize(new THREE.Vector2());
        const prevRatio = renderer.getPixelRatio();
        const prevAspect = camera.aspect;
        renderer.setPixelRatio(1);
        renderer.setSize(W, H, false);
        camera.aspect = W / H;
        // Stills frame tighter than the interactive stage.
        frame(0.35, true);
        snapTo(view);
        camera.updateProjectionMatrix();
        renderer.render(scene, camera);

        const ctx = out.getContext("2d")!;
        const bg = live.current.backdrop;
        const g = ctx.createRadialGradient(W / 2, H * 0.42, W * 0.1, W / 2, H * 0.5, W * 0.85);
        g.addColorStop(0, shadeHex(bg, 0.06));
        g.addColorStop(1, shadeHex(bg, -0.06));
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, W, H);
        ctx.drawImage(renderer.domElement, 0, 0, W, H);
        if (opts.watermark) {
          ctx.font = `600 ${Math.round(W * 0.018)}px ui-monospace, monospace`;
          ctx.fillStyle = isLight(bg) ? "rgba(0,0,0,0.45)" : "rgba(255,255,255,0.55)";
          ctx.textAlign = "right";
          ctx.fillText(opts.watermark, W - W * 0.04, H - W * 0.04);
        }
        renderer.setPixelRatio(prevRatio);
        renderer.setSize(prevSize.x, prevSize.y, false);
        camera.aspect = prevAspect;
        camera.updateProjectionMatrix();
        frame(1, true);
      });
      return new Promise((res) => out.toBlob(res, "image/png"));
    },

    async record(seconds = 6) {
      const s = S.current;
      if (!s?.built || typeof MediaRecorder === "undefined") return null;
      const canvas = s.renderer.domElement as HTMLCanvasElement & { captureStream?: (fps: number) => MediaStream };
      if (!canvas.captureStream) return null;
      const types = ["video/mp4;codecs=avc1.42E01E", "video/mp4", "video/webm;codecs=vp9", "video/webm"];
      const mimeType = types.find((t) => MediaRecorder.isTypeSupported(t));
      if (!mimeType) return null;

      return asSewn(async () => {
        s.scene.background = new THREE.Color(live.current.backdrop);
        const stream = canvas.captureStream(30);
        const rec = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 8_000_000 });
        const chunks: Blob[] = [];
        rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
        const done = new Promise<void>((r) => (rec.onstop = () => r()));
        rec.start();
        const start = performance.now();
        await new Promise<void>((resolve) => {
          const tick = () => {
            const t = Math.min(1, (performance.now() - start) / (seconds * 1000));
            const off = new THREE.Vector3().setFromSpherical(new THREE.Spherical(s.distance, Math.PI / 2 - 0.06, t * Math.PI * 2));
            s.camera.position.copy(TARGET).add(off);
            s.camera.lookAt(TARGET);
            s.renderer.render(s.scene, s.camera);
            if (t < 1) requestAnimationFrame(tick);
            else resolve();
          };
          requestAnimationFrame(tick);
        });
        rec.stop();
        await done;
        stream.getTracks().forEach((t) => t.stop());
        s.scene.background = null;
        return { blob: new Blob(chunks, { type: mimeType.split(";")[0] }), ext: mimeType.startsWith("video/mp4") ? "mp4" : "webm" };
      });
    },
  }));

  return (
    <div className={props.className}>
      <div ref={host} className="absolute inset-0" />
      <div
        aria-hidden={!loading}
        className={`pointer-events-none absolute inset-0 grid place-items-center transition-opacity duration-500 ${loading ? "opacity-100" : "opacity-0"}`}
      >
        <span className="label animate-pulse">Cargando prenda 3D…</span>
      </div>
    </div>
  );
}

function changed(prev: Record<string, unknown> | null | undefined, next: Record<string, unknown>) {
  return !prev || Object.keys(next).some((k) => next[k] !== prev[k]);
}

function shadeHex(hex: string, amt: number) {
  const c = new THREE.Color(hex);
  const hsl = { h: 0, s: 0, l: 0 };
  c.getHSL(hsl);
  c.setHSL(hsl.h, hsl.s, Math.min(1, Math.max(0, hsl.l + amt)));
  return `#${c.getHexString()}`;
}

const isLight = (hex: string) => new THREE.Color(hex).getHSL({ h: 0, s: 0, l: 0 }).l > 0.55;
