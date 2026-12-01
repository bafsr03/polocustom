"use client";

// The configurator: pick the garment, put your artwork on it in 3D, choose how it's made, order.
import { useEffect, useMemo, useRef, useState } from "react";
import {
  COLORS,
  colorById,
  FABRICS,
  FITS,
  PRESETS,
  printArea,
  SIDE_LABEL,
  SIDES,
  SIZES,
  TECHNIQUES,
  TEXT_FONTS,
  TIERS,
  recommendSize,
  type FabricId,
  type FitId,
  type ShipId,
  type SideId,
  type SizeId,
  type TechniqueId,
  type TextFont,
} from "@/lib/catalog";
import { emptyDesign, layerHeight, type Design, type Layer } from "@/lib/design";
import { quote, soles } from "@/lib/pricing";
import Checkout from "./Checkout";
import { FAMILIES, loadTextFonts } from "./fonts";
import dynamic from "next/dynamic";
import type { Focus2D, Mode, View, ViewerHandle } from "./TeeViewer";
import { FONT_STYLE, textAspect } from "./textures";
import { ACCEPT, download, loadImage, prepareArtwork } from "./upload";

/** `file` is what the preview uses; `original` is exactly what the customer uploaded, which the workshop gets. */
export type Asset = { file: File; original: File; img: HTMLImageElement; url: string };

// three.js is the heaviest thing on the page: load it after the page is interactive, not in the first bundle.
const TeeViewer = dynamic(() => import("./TeeViewer"), {
  ssr: false,
  loading: () => (
    <div className="absolute inset-0 grid place-items-center">
      <span className="label animate-pulse">Cargando prenda 3D…</span>
    </div>
  ),
});

const BACKDROPS = [
  { name: "Crema", hex: "#efe9d8" },
  { name: "Arcilla", hex: "#b8a39b" },
  { name: "Durazno", hex: "#f6d3bf" },
  { name: "Salvia", hex: "#c8cdbb" },
  { name: "Cacao", hex: "#2e1414" },
];
const INKS = ["#2e1414", "#fffdf2", "#f65f00", "#e8c15a", "#2f8f7a", "#1f3a6e", "#c1272d", "#8e7cc3"];

const uid = () => Math.random().toString(36).slice(2, 10);

function starter(): Design {
  const d = emptyDesign();
  d.sides.front.push({ id: "starter", kind: "text", text: "TU MARCA", font: "Anton", fill: "#2e1414", x: 0, y: 22, w: 22, aspect: 3.4, rot: 0 });
  return d;
}

export default function Studio({ mpEnabled, whatsapp }: { mpEnabled: boolean; whatsapp?: string }) {
  const [design, setDesign] = useState<Design>(starter);
  const [side, setSide] = useState<SideId>("front");
  const [selected, setSelected] = useState<string | null>("starter");
  const [sizes, setSizes] = useState<Record<SizeId, number>>({ S: 0, M: 1, L: 0 });
  const [ship, setShip] = useState<ShipId>("lima");
  const [assets, setAssets] = useState<Record<string, Asset>>({});
  const [view, setView] = useState<View>("three");
  const [viewNonce, setViewNonce] = useState(0);
  const [spin, setSpin] = useState(false);
  const [mode, setMode] = useState<Mode>("3d");
  // What the flat (2D) view frames, plus a counter so tapping the same button re-frames it.
  const [focus, setFocus] = useState<Focus2D>("front");
  const [focusNonce, setFocusNonce] = useState(0);
  const [backdrop, setBackdrop] = useState(BACKDROPS[0].hex);
  const [fontsReady, setFontsReady] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [checkout, setCheckout] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const viewer = useRef<ViewerHandle>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  const q = useMemo(() => quote(design, sizes, ship), [design, sizes, ship]);
  const images = useMemo(() => Object.fromEntries(Object.entries(assets).map(([k, a]) => [k, a.img])), [assets]);
  // A new object once fonts load, so the viewer repaints text in the right face.
  const families = useMemo(() => ({ ...FAMILIES }), [fontsReady]); // eslint-disable-line react-hooks/exhaustive-deps
  const previewSize = useMemo(() => SIZES.reduce((a, b) => (sizes[b] > sizes[a] ? b : a), "M" as SizeId), [sizes]);
  const layers = design.sides[side];
  const current = SIDES.flatMap((s) => design.sides[s].map((l) => ({ side: s, l }))).find((x) => x.l.id === selected);

  useEffect(() => {
    loadTextFonts().then(() => {
      setFontsReady(true);
      // Text measured before the face arrived had the fallback's proportions.
      setDesign((d) => mapLayers(d, (l) => (l.kind === "text" && l.text && l.font ? { ...l, aspect: textAspect(l.text, l.font, FAMILIES) } : l)));
    });
  }, []);

  function showSide(s: SideId) {
    setSide(s);
    setView(s);
    setViewNonce((n) => n + 1);
    frame2d(s);
  }

  function frame2d(f: Focus2D) {
    setFocus(f);
    setFocusNonce((n) => n + 1);
  }

  function patch(id: string, p: Partial<Layer>) {
    setDesign((d) => mapLayers(d, (l) => (l.id === id ? { ...l, ...p } : l)));
  }

  function remove(id: string) {
    setDesign((d) => ({ ...d, sides: { front: d.sides.front.filter((l) => l.id !== id), back: d.sides.back.filter((l) => l.id !== id) } }));
    setSelected(null);
  }

  function addLayer(s: SideId, layer: Layer) {
    setDesign((d) => ({ ...d, sides: { ...d.sides, [s]: [...d.sides[s], layer] } }));
    setSelected(layer.id);
  }

  /** Width that fits the layer inside the print area at its aspect. */
  function fitWidth(s: SideId, want: number, aspect: number) {
    const a = printArea(design.fit, s);
    return Math.min(want, a.x1 - a.x0, (a.y1 - a.y0) * aspect);
  }

  async function addImages(files: FileList | File[]) {
    setError(null);
    for (const raw of Array.from(files).slice(0, 4)) {
      try {
        setBusy("Cargando tu diseño…");
        const file = await prepareArtwork(raw);
        const { img, url, aspect } = await loadImage(file);
        const id = uid();
        setAssets((a) => ({ ...a, [id]: { file, original: raw, img, url } }));
        const p = PRESETS[side][0];
        addLayer(side, { id, kind: "image", name: raw.name, x: p.x, y: p.y, w: fitWidth(side, p.w, aspect), aspect, rot: 0 });
      } catch (e) {
        setError(e instanceof Error ? e.message : "No pudimos abrir esa imagen.");
      } finally {
        setBusy(null);
      }
    }
  }

  function addText() {
    const fill = colorById(design.color).light ? "#2e1414" : "#fffdf2";
    const text = "TU TEXTO";
    const aspect = textAspect(text, "Anton", FAMILIES);
    const p = PRESETS[side][0];
    addLayer(side, { id: uid(), kind: "text", text, font: "Anton", fill, x: p.x, y: p.y + (layers.length ? 12 : 0), w: fitWidth(side, 18, aspect), aspect, rot: 0 });
  }

  function applyPreset(presetId: string) {
    if (!current) return;
    const p = PRESETS[current.side].find((x) => x.id === presetId)!;
    patch(current.l.id, { x: p.x, y: p.y, w: fitWidth(current.side, p.w, current.l.aspect), rot: 0 });
  }

  function setFit(fit: FitId) {
    // Keep artwork inside the new print area.
    setDesign((d) => {
      const next = { ...d, fit };
      for (const s of SIDES) {
        const a = printArea(fit, s);
        next.sides = { ...next.sides, [s]: next.sides[s].map((l) => ({ ...l, x: clamp(l.x, a.x0, a.x1), y: clamp(l.y, a.y0, a.y1) })) };
      }
      return next;
    });
  }

  async function exportPhoto() {
    if (!viewer.current) return;
    setBusy("Renderizando foto…");
    const blob = await viewer.current.snapshot(view === "back" ? "back" : view === "front" ? "front" : "three", { watermark: "polocustom.pe" });
    setBusy(null);
    if (blob) download(blob, `polocustom-${view}.png`);
  }

  async function exportVideo() {
    if (!viewer.current) return;
    setBusy("Grabando video 360°…");
    const out = await viewer.current.record(6);
    setBusy(null);
    if (out) download(out.blob, `polocustom-360.${out.ext}`);
    else setError("Tu navegador no permite grabar video. Prueba en Chrome.");
  }

  const fit = FITS[design.fit];
  const color = colorById(design.color);
  const tech = TECHNIQUES[design.technique];

  return (
    <div className="lg:grid lg:h-[calc(100svh-56px)] lg:grid-cols-[minmax(0,1fr)_440px]">
      {/* Stage */}
      <section
        className="sticky top-14 z-20 h-[48svh] overflow-hidden transition-colors duration-500 lg:relative lg:top-0 lg:h-full"
        style={{ background: `radial-gradient(120% 90% at 50% 38%, ${tint(backdrop, 0.05)} 0%, ${backdrop} 55%, ${tint(backdrop, -0.07)} 100%)` }}
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          if (e.dataTransfer.files.length) addImages(e.dataTransfer.files);
        }}
      >
        <TeeViewer
          ref={viewer}
          className="absolute inset-0"
          design={design}
          size={previewSize}
          images={images}
          families={families}
          backdrop={backdrop}
          view={view}
          viewNonce={viewNonce}
          autoRotate={spin && mode === "3d"}
          mode={mode}
          side={side}
          focus={focus}
          focusNonce={focusNonce}
          guides
          interactive
          selectedId={selected}
          onSelect={(s, id) => {
            if (id) setSide(s);
            setSelected(id);
          }}
          onMove={(_s, id, x, y) => patch(id, { x, y })}
        />

        <div className="pointer-events-none absolute inset-x-0 top-0 flex flex-wrap items-start justify-between gap-2 p-3 md:p-4">
          <div className="pointer-events-auto flex items-center gap-1.5">
            <div className="flex rounded-md border border-line bg-paper/80 p-1 backdrop-blur" role="group" aria-label="Vista">
              {(["3d", "2d"] as Mode[]).map((m) => (
                <button
                  key={m}
                  onClick={() => {
                    // The flat view opens on the side being designed.
                    if (m === "2d" && mode !== "2d") frame2d(side);
                    setMode(m);
                  }}
                  aria-pressed={mode === m}
                  className={`h-8 rounded-md px-3 text-[13px] font-bold uppercase transition-colors duration-300 ${mode === m ? "bg-accent text-ink" : "text-ink/70 hover:text-ink"}`}
                >
                  {m}
                </button>
              ))}
            </div>
            <div className="flex rounded-md border border-line bg-paper/80 p-1 backdrop-blur">
              {mode === "2d"
                ? (["all", "front", "back"] as Focus2D[]).map((f) => (
                    <button
                      key={f}
                      onClick={() => (f === "all" ? frame2d("all") : showSide(f))}
                      className={`h-8 rounded-md px-3 text-[13px] font-semibold transition-colors duration-300 ${focus === f ? "bg-ink text-paper" : "text-ink/70 hover:text-ink"}`}
                    >
                      {f === "all" ? "Todo" : f === "front" ? "Frente" : "Espalda"}
                    </button>
                  ))
                : (["front", "three", "back"] as View[]).map((v) => (
                    <button
                      key={v}
                      onClick={() => {
                        setView(v);
                        setViewNonce((n) => n + 1);
                        if (v !== "three") setSide(v);
                      }}
                      className={`h-8 rounded-md px-3 text-[13px] font-semibold transition-colors duration-300 ${view === v ? "bg-ink text-paper" : "text-ink/70 hover:text-ink"}`}
                    >
                      {v === "front" ? "Frente" : v === "back" ? "Espalda" : "3/4"}
                    </button>
                  ))}
              {mode === "3d" && (
                <button
                  onClick={() => setSpin((s) => !s)}
                  aria-pressed={spin}
                  className={`h-8 rounded-md px-3 text-[13px] font-semibold transition-colors duration-300 ${spin ? "bg-accent text-ink" : "text-ink/70 hover:text-ink"}`}
                >
                  Girar
                </button>
              )}
            </div>
          </div>
          <div
            className={`flex items-center gap-1.5 rounded-md border border-line bg-paper/80 p-1 pl-3 backdrop-blur transition-opacity duration-300 ${mode === "2d" ? "pointer-events-none opacity-0" : "pointer-events-auto"}`}
            aria-hidden={mode === "2d"}
          >
            <span className="label hidden sm:inline">Fondo</span>
            {BACKDROPS.map((b) => (
              <button
                key={b.hex}
                title={b.name}
                aria-label={`Fondo ${b.name}`}
                onClick={() => setBackdrop(b.hex)}
                className={`size-6 rounded-full border transition ${backdrop === b.hex ? "border-ink ring-2 ring-ink/20" : "border-black/15"}`}
                style={{ background: b.hex }}
              />
            ))}
          </div>
        </div>

        <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-between gap-2 p-3 md:p-4">
          {mode === "2d" ? (
            <p className="label min-w-0 leading-relaxed md:max-w-[280px]">
              <span className="md:hidden">Arrastra para moverte · pellizca para acercar</span>
              <span className="hidden md:inline">Molde plano: arrastra para moverte, rueda para acercar, arrastra tu diseño para ubicarlo.</span>
            </p>
          ) : (
            <p className="label hidden max-w-[260px] leading-relaxed md:block">
              Arrastra tu diseño sobre el polo para moverlo. Arrastra fuera para girar, rueda para acercar.
            </p>
          )}
          <div className="pointer-events-auto ml-auto flex shrink-0 gap-1.5">
            <button onClick={exportPhoto} disabled={!!busy} className="h-9 whitespace-nowrap rounded-md border border-line bg-paper/85 px-3.5 text-[13px] font-semibold backdrop-blur hover:bg-paper disabled:opacity-50">
              Foto PNG
            </button>
            <button onClick={exportVideo} disabled={!!busy} className="h-9 whitespace-nowrap rounded-md border border-line bg-paper/85 px-3.5 text-[13px] font-semibold backdrop-blur hover:bg-paper disabled:opacity-50">
              Video 360°
            </button>
          </div>
        </div>

        {/* Zoom, for the flat view (pinch and the wheel work too). */}
        <div
          className={`absolute right-3 top-1/2 flex -translate-y-1/2 flex-col overflow-hidden rounded-md border border-line bg-paper/85 backdrop-blur transition-all duration-300 md:right-4 ${mode === "2d" ? "opacity-100" : "pointer-events-none translate-x-3 opacity-0"}`}
          aria-hidden={mode !== "2d"}
        >
          <ZoomButton label="Acercar" onClick={() => viewer.current?.zoom(0.7)}>
            <path d="M12 5v14M5 12h14" />
          </ZoomButton>
          <ZoomButton label="Alejar" onClick={() => viewer.current?.zoom(1 / 0.7)}>
            <path d="M5 12h14" />
          </ZoomButton>
          <ZoomButton label="Encuadrar" onClick={() => frame2d(focus)}>
            <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />
          </ZoomButton>
        </div>

        {(busy || dragOver) && (
          <div className="absolute inset-0 grid place-items-center bg-bone/50 backdrop-blur-[2px]">
            <p className="rounded-md bg-ink px-4 py-2 text-[13px] font-semibold text-paper">{dragOver ? "Suelta para agregar tu diseño" : busy}</p>
          </div>
        )}
      </section>

      {/* Controls */}
      <aside className="relative flex flex-col border-line bg-paper lg:h-full lg:min-h-0 lg:border-l">
        <div className="flex-1 space-y-8 px-4 pb-8 pt-6 md:px-6 lg:overflow-y-auto">
          <Step n="01" title="Prenda">
            <div className="grid grid-cols-3 gap-2">
              {(Object.keys(FITS) as FitId[]).map((id) => (
                <Option key={id} active={design.fit === id} onClick={() => setFit(id)} title={FITS[id].name} sub={FITS[id].blurb} />
              ))}
            </div>
            <p className="label mt-5 mb-2">Color · {color.name}</p>
            <div className="flex flex-wrap gap-2">
              {COLORS.map((c) => (
                <button
                  key={c.id}
                  title={c.name}
                  aria-label={c.name}
                  onClick={() => setDesign((d) => ({ ...d, color: c.id }))}
                  className={`size-9 rounded-full border transition ${design.color === c.id ? "border-ink ring-2 ring-accent ring-offset-2 ring-offset-paper" : "border-black/15 hover:scale-105"}`}
                  style={{ background: c.heather ? `repeating-linear-gradient(45deg, ${c.hex}, ${c.hex} 2px, #b9b9b6 2px, #b9b9b6 3px)` : c.hex }}
                />
              ))}
            </div>
            <p className="label mt-5 mb-2">Tela</p>
            <div className="grid gap-1.5">
              {(Object.keys(FABRICS) as FabricId[]).map((id) => {
                const f = FABRICS[id];
                return (
                  <button
                    key={id}
                    onClick={() => setDesign((d) => ({ ...d, fabric: id }))}
                    className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-left transition ${design.fabric === id ? "border-ink bg-paper" : "border-line hover:border-ink/40"}`}
                  >
                    <span>
                      <span className="block text-[14px] font-semibold">
                        {f.name} <span className="font-mono text-[12px] font-normal text-mute">{f.weight}</span>
                      </span>
                      <span className="block text-[12.5px] text-mute">{f.blurb}</span>
                    </span>
                    <span className="font-mono text-[12px] text-mute">{f.price ? `+${soles(f.price)}` : "incluido"}</span>
                  </button>
                );
              })}
            </div>
          </Step>

          <Step n="02" title="Diseño">
            <div className="mb-3 flex rounded-md border border-line p-1">
              {SIDES.map((s) => (
                <button
                  key={s}
                  onClick={() => showSide(s)}
                  className={`h-8 flex-1 rounded-md text-[13px] font-semibold transition ${side === s ? "bg-ink text-paper" : "text-ink/65 hover:text-ink"}`}
                >
                  {SIDE_LABEL[s]} {design.sides[s].length ? `· ${design.sides[s].length}` : ""}
                </button>
              ))}
            </div>
            <input
              ref={fileInput}
              type="file"
              accept={ACCEPT}
              multiple
              hidden
              onChange={(e) => {
                if (e.target.files?.length) addImages(e.target.files);
                e.target.value = "";
              }}
            />
            <div className="grid grid-cols-[1fr_auto] gap-2">
              <button
                onClick={() => fileInput.current?.click()}
                className="rounded-xl border border-dashed border-ink/30 bg-paper px-4 py-4 text-left transition hover:border-accent"
              >
                <span className="block text-[14px] font-semibold">Subir logo o diseño</span>
                <span className="block text-[12.5px] text-mute">PNG con fondo transparente, SVG, JPG o WEBP</span>
              </button>
              <button onClick={addText} className="rounded-xl border border-line bg-paper px-4 text-[14px] font-semibold transition hover:border-ink/40">
                + Texto
              </button>
            </div>
            {error && <p className="mt-2 text-[13px] text-bad">{error}</p>}

            {layers.length > 0 && (
              <ul className="mt-3 space-y-1.5">
                {layers.map((l) => (
                  <li key={l.id}>
                    <button
                      onClick={() => setSelected(l.id)}
                      className={`flex w-full items-center gap-3 rounded-xl border px-3 py-2 text-left transition ${selected === l.id ? "border-accent bg-paper" : "border-line hover:border-ink/30"}`}
                    >
                      <span className="grid size-9 shrink-0 place-items-center overflow-hidden rounded-lg border border-line bg-bone">
                        {l.kind === "image" && assets[l.id] ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={assets[l.id].url} alt="" className="size-full object-contain" />
                        ) : (
                          <span className="text-[13px] font-bold" style={{ color: l.fill }}>
                            Aa
                          </span>
                        )}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[13.5px] font-semibold">{l.kind === "image" ? l.name : l.text}</span>
                        <span className="block font-mono text-[11.5px] text-mute">
                          {l.w.toFixed(1)} × {layerHeight(l).toFixed(1)} cm
                          {(() => {
                            // Print shops want ~150 dpi at final size; below that the print looks soft.
                            const a = assets[l.id];
                            if (l.kind !== "image" || !a || a.file.type === "image/svg+xml") return null;
                            const dpi = Math.round(a.img.naturalWidth / (l.w / 2.54));
                            return dpi < 150 ? <span className="text-warn"> · baja resolución ({dpi} dpi), reduce el tamaño o sube un archivo más grande</span> : null;
                          })()}
                        </span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}

            {current && current.side === side && (
              <div className="mt-3 space-y-4 rounded-2xl border border-line bg-paper p-4">
                {current.l.kind === "text" && (
                  <>
                    <textarea
                      value={current.l.text}
                      rows={2}
                      maxLength={80}
                      onChange={(e) => {
                        const text = e.target.value;
                        const aspect = textAspect(text || " ", current.l.font!, FAMILIES);
                        patch(current.l.id, { text, aspect, w: fitWidth(current.side, current.l.w, aspect) });
                      }}
                      className="w-full resize-none rounded-lg border border-line px-3 py-2 text-[15px] outline-none focus:border-ink"
                      aria-label="Texto"
                    />
                    <div className="flex flex-wrap gap-1.5">
                      {TEXT_FONTS.map((f) => (
                        <button
                          key={f}
                          onClick={() => {
                            const aspect = textAspect(current.l.text || " ", f, FAMILIES);
                            patch(current.l.id, { font: f as TextFont, aspect, w: fitWidth(current.side, current.l.w, aspect) });
                          }}
                          className={`h-8 rounded-md border px-3 text-[14px] transition ${current.l.font === f ? "border-ink bg-ink text-paper" : "border-line hover:border-ink/40"}`}
                          style={{ fontFamily: FAMILIES[f], fontWeight: FONT_STYLE[f].weight, fontStyle: FONT_STYLE[f].italic ? "italic" : undefined }}
                        >
                          {FONT_STYLE[f].label}
                        </button>
                      ))}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {INKS.map((c) => (
                        <button
                          key={c}
                          aria-label={`Color ${c}`}
                          onClick={() => patch(current.l.id, { fill: c })}
                          className={`size-7 rounded-full border ${current.l.fill === c ? "ring-2 ring-accent ring-offset-2" : "border-black/15"}`}
                          style={{ background: c }}
                        />
                      ))}
                      <label className="relative size-7 cursor-pointer overflow-hidden rounded-full border border-black/15" title="Otro color" style={{ background: "conic-gradient(red, yellow, lime, cyan, blue, magenta, red)" }}>
                        <input type="color" value={current.l.fill} onChange={(e) => patch(current.l.id, { fill: e.target.value })} className="absolute inset-0 opacity-0" />
                      </label>
                    </div>
                  </>
                )}
                <Slider
                  label="Ancho"
                  value={current.l.w}
                  min={2}
                  max={fitWidth(current.side, 40, current.l.aspect)}
                  step={0.5}
                  format={(v) => `${v.toFixed(1)} cm`}
                  onChange={(w) => patch(current.l.id, { w })}
                />
                <Slider label="Rotación" value={current.l.rot} min={-45} max={45} step={1} format={(v) => `${v}°`} onChange={(rot) => patch(current.l.id, { rot })} />
                <div>
                  <p className="label mb-2">Ubicación</p>
                  <div className="flex flex-wrap gap-1.5">
                    {PRESETS[current.side].map((p) => (
                      <button key={p.id} onClick={() => applyPreset(p.id)} className="h-8 rounded-md border border-line px-3 text-[13px] hover:border-ink/40">
                        {p.name}
                      </button>
                    ))}
                    <button onClick={() => patch(current.l.id, { x: 0 })} className="h-8 rounded-md border border-line px-3 text-[13px] hover:border-ink/40">
                      Centrar
                    </button>
                  </div>
                </div>
                <div className="flex gap-2 border-t border-line pt-3">
                  <button
                    onClick={() => {
                      const id = uid();
                      if (current.l.kind === "image" && assets[current.l.id]) setAssets((a) => ({ ...a, [id]: a[current.l.id] }));
                      addLayer(current.side, { ...current.l, id, y: clamp(current.l.y + 6, printArea(design.fit, current.side).y0, printArea(design.fit, current.side).y1) });
                    }}
                    className="h-9 flex-1 rounded-md border border-line text-[13px] font-semibold hover:border-ink/40"
                  >
                    Duplicar
                  </button>
                  <button onClick={() => remove(current.l.id)} className="h-9 flex-1 rounded-md border border-bad/30 text-[13px] font-semibold text-bad hover:bg-bad/5">
                    Eliminar
                  </button>
                </div>
              </div>
            )}
          </Step>

          <Step n="03" title="Técnica">
            <div className="grid gap-2">
              {(Object.keys(TECHNIQUES) as TechniqueId[]).map((id) => {
                const t = TECHNIQUES[id];
                return (
                  <button
                    key={id}
                    onClick={() => setDesign((d) => ({ ...d, technique: id, ...(id === "sublimacion" ? { fabric: "dryfit" as FabricId } : {}) }))}
                    className={`rounded-xl border px-3.5 py-3 text-left transition ${design.technique === id ? "border-ink bg-paper" : "border-line hover:border-ink/40"}`}
                  >
                    <span className="flex items-baseline justify-between gap-3">
                      <span className="text-[14.5px] font-semibold">{t.name}</span>
                      <span className="font-mono text-[11.5px] text-mute">
                        mín. {t.minQty} · {t.leadDays} días
                      </span>
                    </span>
                    <span className="mt-0.5 block text-[12.5px] leading-snug text-mute">{t.blurb}</span>
                  </button>
                );
              })}
            </div>
            {tech.perInk && (
              <div className="mt-3 grid gap-2 rounded-xl border border-line bg-paper p-3.5">
                <p className="label">Colores de tinta por lado</p>
                {SIDES.filter((s) => design.sides[s].length).map((s) => (
                  <div key={s} className="flex items-center justify-between">
                    <span className="text-[14px]">{SIDE_LABEL[s]}</span>
                    <Stepper value={design.inks[s]} min={1} max={6} onChange={(v) => setDesign((d) => ({ ...d, inks: { ...d.inks, [s]: v } }))} />
                  </div>
                ))}
              </div>
            )}
          </Step>

          <Step n="04" title="Tallas y cantidad">
            <div className="divide-y divide-line rounded-xl border border-line bg-paper">
              {SIZES.map((s) => {
                const m = fit.measures[s];
                return (
                  <div key={s} className="flex items-center justify-between px-3.5 py-2.5">
                    <span>
                      <span className="text-[15px] font-semibold">{s}</span>
                      <span className="ml-2 font-mono text-[11.5px] text-mute">
                        largo {m.length} · ancho {m.width} cm
                      </span>
                    </span>
                    <Stepper value={sizes[s]} min={0} max={5000} onChange={(v) => setSizes((z) => ({ ...z, [s]: v }))} />
                  </div>
                );
              })}
            </div>
            <SizeHelper fit={design.fit} onPick={(s) => setSizes((z) => (z.S + z.M + z.L <= 1 ? { S: 0, M: 0, L: 0, [s]: 1 } : z))} />
            <div className="mt-4">
              <p className="label mb-2">Precio por volumen</p>
              <div className="grid grid-cols-5 gap-1 text-center">
                {TIERS.map((t) => {
                  const active = q.qty >= t.min && !TIERS.some((u) => u.min > t.min && q.qty >= u.min);
                  return (
                    <div key={t.min} className={`rounded-lg border px-1 py-2 ${active ? "border-ink bg-ink text-paper" : "border-line"}`}>
                      <div className="font-mono text-[11px] opacity-70">{t.min}+</div>
                      <div className="text-[13px] font-semibold">{t.off ? `-${Math.round(t.off * 100)}%` : "—"}</div>
                    </div>
                  );
                })}
              </div>
            </div>
          </Step>
        </div>

        {/* Price */}
        <div className="sticky bottom-0 border-t border-line bg-paper/95 px-4 py-4 backdrop-blur md:px-6">
          {q.issues[0] ? (
            <p className="mb-3 rounded-lg bg-warn/10 px-3 py-2 text-[13px] text-warn">{q.issues[0]}</p>
          ) : q.nextTier ? (
            <p className="mb-3 text-[13px] text-mute">
              Agrega <b className="text-ink">{q.nextTier.add}</b> más y ahorra <b className="text-ink">{q.nextTier.pct}%</b> en cada polo.
            </p>
          ) : null}
          <div className="flex items-end justify-between gap-4">
            <div>
              <p className="label">
                {q.qty} {q.qty === 1 ? "polo" : "polos"} · {soles(q.unit)} c/u{q.discountPct ? ` · -${q.discountPct}%` : ""}
              </p>
              <p className="text-[28px] font-display tracking-tight">{soles(q.subtotal)}</p>
              <p className="text-[12.5px] text-mute">Listo en ~{q.leadDays} días hábiles · hecho en Gamarra</p>
            </div>
            <button
              onClick={() => setCheckout(true)}
              disabled={q.issues.length > 0}
              className="btn btn-primary btn-arrow h-12 shrink-0 px-6"
            >
              Hacer pedido
            </button>
          </div>
        </div>
      </aside>

      {checkout && (
        <Checkout
          design={design}
          sizes={sizes}
          ship={ship}
          setShip={setShip}
          assets={assets}
          viewer={viewer}
          mpEnabled={mpEnabled}
          whatsapp={whatsapp}
          onClose={() => setCheckout(false)}
        />
      )}
    </div>
  );
}

function ZoomButton({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button onClick={onClick} aria-label={label} title={label} className="grid size-10 place-items-center text-ink/75 transition hover:bg-ink/5 hover:text-ink">
      <svg viewBox="0 0 24 24" className="size-[18px]" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        {children}
      </svg>
    </button>
  );
}

function mapLayers(d: Design, f: (l: Layer) => Layer): Design {
  return { ...d, sides: { front: d.sides.front.map(f), back: d.sides.back.map(f) } };
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

function tint(hex: string, amt: number) {
  const n = parseInt(hex.slice(1), 16);
  const ch = (s: number) => clamp(Math.round(((n >> s) & 255) + 255 * amt), 0, 255);
  return `rgb(${ch(16)} ${ch(8)} ${ch(0)})`;
}

function Step({ n, title, children }: { n: string; title: string; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="mb-3 flex items-baseline gap-2.5">
        <span className="font-mono text-[12px] text-accent">{n}</span>
        <span className="text-[19px] font-display tracking-tight">{title}</span>
      </h2>
      {children}
    </section>
  );
}

function Option({ active, onClick, title, sub }: { active: boolean; onClick: () => void; title: string; sub: string }) {
  return (
    <button onClick={onClick} className={`rounded-xl border px-3.5 py-3 text-left transition ${active ? "border-ink bg-paper" : "border-line hover:border-ink/40"}`}>
      <span className="block text-[15px] font-semibold">{title}</span>
      <span className="block text-[12.5px] text-mute">{sub}</span>
    </button>
  );
}

function Stepper({ value, min, max, onChange }: { value: number; min: number; max: number; onChange: (v: number) => void }) {
  const set = (v: number) => onChange(clamp(Math.floor(v || 0), min, max));
  return (
    <div className="flex items-center rounded-md border border-line">
      <button aria-label="Menos" onClick={() => set(value - 1)} className="grid size-8 place-items-center text-[17px] text-ink/70 hover:text-ink">
        −
      </button>
      <input
        type="number"
        inputMode="numeric"
        value={value}
        onChange={(e) => set(Number(e.target.value))}
        className="w-11 bg-transparent text-center font-mono text-[14px] outline-none"
        aria-label="Cantidad"
      />
      <button aria-label="Más" onClick={() => set(value + 1)} className="grid size-8 place-items-center text-[17px] text-ink/70 hover:text-ink">
        +
      </button>
    </div>
  );
}

function Slider({ label, value, min, max, step, format, onChange }: { label: string; value: number; min: number; max: number; step: number; format: (v: number) => string; onChange: (v: number) => void }) {
  return (
    <label className="block">
      <span className="mb-1 flex justify-between">
        <span className="label">{label}</span>
        <span className="font-mono text-[12px]">{format(value)}</span>
      </span>
      <input type="range" min={min} max={max} step={step} value={Math.min(value, max)} onChange={(e) => onChange(Number(e.target.value))} className="w-full" />
    </label>
  );
}

function SizeHelper({ fit, onPick }: { fit: FitId; onPick: (s: SizeId) => void }) {
  const [height, setHeight] = useState(170);
  const [build, setBuild] = useState<"delgado" | "medio" | "robusto">("medio");
  const size = recommendSize(height, build);
  return (
    <div className="mt-3 rounded-xl bg-bone/70 p-3.5">
      <p className="label mb-2">¿Qué talla soy?</p>
      <div className="flex flex-wrap items-center gap-2 text-[14px]">
        <label className="flex items-center gap-1.5">
          Mido
          <input
            type="number"
            value={height}
            onChange={(e) => setHeight(Number(e.target.value) || 0)}
            className="w-16 rounded-lg border border-line bg-paper px-2 py-1 text-center font-mono"
            aria-label="Altura en cm"
          />
          cm,
        </label>
        <select value={build} onChange={(e) => setBuild(e.target.value as typeof build)} className="rounded-lg border border-line bg-paper px-2 py-1" aria-label="Contextura">
          <option value="delgado">delgado</option>
          <option value="medio">contextura media</option>
          <option value="robusto">robusto</option>
        </select>
      </div>
      <p className="mt-2 text-[13.5px]">
        Te recomendamos <b>{size}</b> en {FITS[fit].name.toLowerCase()}
        {fit === "oversize" ? " (tu talla de siempre: el corte ya es amplio)" : ""}.{" "}
        <button onClick={() => onPick(size)} className="font-semibold text-accent-ink underline underline-offset-2">
          Usar {size}
        </button>
      </p>
    </div>
  );
}
