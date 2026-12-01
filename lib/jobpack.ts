// What a workshop downloads for a job: the original artwork, the mockups and a printable ficha técnica,
// one by one or together in a ZIP. Server-only; callers check who may see the order.
import { promises as fs } from "node:fs";
import path from "node:path";
import { colorById, FABRICS, FITS, SIDE_LABEL, SIDES, SIZES, TECHNIQUES } from "./catalog";
import { layerHeight, sideExtent, type Layer } from "./design";
import { isOurFile, LOCAL_NAME, UPLOAD_DIR } from "./files";
import { dueDate } from "./orders";
import type { Order } from "./types";
import { zipStream, type ZipEntry } from "./zip";

export const QC_CHECKS = [
  "Medidas de largo y ancho dentro de ±1 cm de la tabla",
  "Estampado centrado y a la altura indicada (medir desde el hombro)",
  "Colores fieles a las vistas; sin manchas, grietas ni fantasmas",
  "Costuras parejas, sin hilos sueltos; cuello sin deformar",
  "Planchado, doblado y embolsado individual con etiqueta de talla",
];

const TYPES: Record<string, string> = { png: "image/png", jpg: "image/jpeg", webp: "image/webp", svg: "image/svg+xml" };

const extOf = (src: string) => (new URL(src, "http://x").pathname.match(/\.([a-z0-9]+)$/i)?.[1] ?? "bin").toLowerCase();
const safe = (s: string) => s.normalize("NFC").replace(/[\\/:*?"<>|\u0000-\u001f]+/g, "-").replace(/\s+/g, " ").trim().slice(0, 80) || "archivo";

/** The file as the customer named it, with the extension of what we actually stored. */
export function artName(l: Layer) {
  const base = safe((l.name ?? "arte").replace(/\.[^.]+$/, ""));
  return `${base}.${extOf(l.src!)}`;
}

/** Opens one of our stored files, local (dev) or on Vercel Blob. */
async function openFile(src: string): Promise<ReadableStream<Uint8Array> | Uint8Array<ArrayBuffer> | null> {
  if (!isOurFile(src)) return null;
  if (src.startsWith("/files/")) {
    const name = src.slice(7);
    return LOCAL_NAME.test(name) ? new Uint8Array(await fs.readFile(path.join(UPLOAD_DIR, name))) : null;
  }
  const res = await fetch(src);
  return res.ok && res.body ? res.body : null;
}

const imageLayers = (o: Order) => SIDES.flatMap((s) => o.design.sides[s].filter((l) => l.kind === "image" && l.src).map((l) => ({ side: s, l })));

const disposition = (name: string) =>
  `attachment; filename="${name.replace(/[^\x20-\x7e]/g, "_").replace(/"/g, "")}"; filename*=UTF-8''${encodeURIComponent(name)}`;

/** One original artwork file, downloaded under its own name. */
export async function layerFileResponse(o: Order, layerId: string) {
  const hit = imageLayers(o).find((x) => x.l.id === layerId);
  const body = hit && (await openFile(hit.l.src!));
  if (!hit || !body) return new Response("No encontrado", { status: 404 });
  const name = artName(hit.l);
  return new Response(body, {
    headers: {
      "Content-Type": TYPES[extOf(hit.l.src!)] ?? "application/octet-stream",
      "Content-Disposition": disposition(name),
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

/** Everything for the job in one ZIP: ficha-tecnica.html, vistas/ and arte/. */
export function jobZipResponse(o: Order, forWho: string) {
  const entries: ZipEntry[] = [];
  const used = new Set<string>();
  const unique = (name: string) => {
    let n = name, i = 2;
    while (used.has(n)) n = name.replace(/(\.[^.]+)?$/, ` (${i++})$1`);
    used.add(n);
    return n;
  };

  const art = imageLayers(o).map(({ side, l }, i) => ({ l, path: unique(`arte/${String(i + 1).padStart(2, "0")} ${SIDE_LABEL[side].toLowerCase()} - ${artName(l)}`) }));
  const views = SIDES.filter((s) => o.mockups[s]).map((s) => ({ s, path: `vistas/${SIDE_LABEL[s].toLowerCase()}.${extOf(o.mockups[s]!)}` }));

  entries.push({ name: "ficha-tecnica.html", open: async () => new TextEncoder().encode(fichaHtml(o, forWho, art, views)) });
  for (const v of views) entries.push({ name: v.path, open: () => openFile(o.mockups[v.s]!) });
  for (const a of art) entries.push({ name: a.path, open: () => openFile(a.l.src!) });

  return new Response(zipStream(entries), {
    headers: {
      "Content-Type": "application/zip",
      "Content-Disposition": disposition(`${o.code} ficha y archivos.zip`),
      "Cache-Control": "private, no-store",
    },
  });
}

const esc = (s: unknown) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const fmt = (d: Date) => d.toLocaleDateString("es-PE", { day: "numeric", month: "long", year: "numeric", timeZone: "America/Lima" });
const where = (x: number, y: number) =>
  `${Math.abs(x) < 0.5 ? "centrado" : `${Math.abs(x).toFixed(1)} cm a la ${x > 0 ? "derecha" : "izquierda"} del centro`}; centro del diseño a ${y.toFixed(1)} cm bajo el hombro`;

/** A standalone ficha técnica that opens offline next to the files in the ZIP and prints on one or two pages. */
function fichaHtml(o: Order, forWho: string, art: { l: Layer; path: string }[], views: { s: string; path: string }[]) {
  const d = o.design;
  const fit = FITS[d.fit];
  const fabric = FABRICS[d.fabric];
  const color = colorById(d.color);
  const tech = TECHNIQUES[d.technique];
  const due = dueDate(o);
  const fileOf = new Map(art.map((a) => [a.l.id, a.path]));
  const inks = tech.perInk ? ` · ${SIDES.filter((s) => d.sides[s].length).map((s) => `${SIDE_LABEL[s]} ${d.inks[s]} tinta(s)`).join(", ")}` : "";

  const sides = SIDES.filter((s) => d.sides[s].length)
    .map(
      (s) => `<h2>${esc(SIDE_LABEL[s])} · área total ${sideExtent(d.sides[s]).toFixed(1)} cm</h2>
<table><tr><th>#</th><th>Elemento</th><th>Tamaño</th><th>Ubicación</th><th>Archivo</th></tr>
${d.sides[s]
  .map(
    (l, i) => `<tr><td>${String(i + 1).padStart(2, "0")}</td><td>${l.kind === "image" ? esc(l.name ?? "Arte") : `Texto “${esc(l.text)}”<br><small>fuente ${esc(l.font)} · color ${esc(l.fill)}</small>`}</td>
<td>${l.w.toFixed(1)} × ${layerHeight(l).toFixed(1)} cm${l.rot ? `<br><small>girado ${l.rot}°</small>` : ""}</td><td>${esc(where(l.x, l.y))}</td>
<td>${fileOf.has(l.id) ? `<a href="${esc(encodeURI(fileOf.get(l.id)!))}">${esc(fileOf.get(l.id)!)}</a>` : "—"}</td></tr>`,
  )
  .join("\n")}</table>`,
    )
    .join("\n");

  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Ficha técnica ${esc(o.code)}</title>
<style>
body{font:14px/1.45 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;color:#1d1a17;max-width:960px;margin:32px auto;padding:0 20px}
h1{font-size:30px;margin:4px 0 2px}h2{font-size:16px;margin:28px 0 8px}small{color:#6f6860}
.eyebrow{font:12px ui-monospace,Menlo,monospace;text-transform:uppercase;letter-spacing:.08em;color:#6f6860}
.views{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:14px;margin:20px 0}
.views figure{margin:0;border:1px solid #e2dccf;border-radius:12px;overflow:hidden;background:#f5f1e8}
.views img{display:block;width:100%}.views figcaption{padding:6px 10px;font-size:12px;color:#6f6860}
table{width:100%;border-collapse:collapse}th,td{text-align:left;padding:7px 9px;border-bottom:1px solid #e2dccf;vertical-align:top}
th{font:11px ui-monospace,Menlo,monospace;text-transform:uppercase;letter-spacing:.06em;color:#6f6860;background:#f5f1e8}
.spec td:first-child{width:130px;color:#6f6860}.sw{display:inline-block;width:12px;height:12px;border-radius:50%;border:1px solid #0003;vertical-align:-1px;margin-right:6px}
ul.qc{list-style:none;padding:0}ul.qc li:before{content:"☐  "}
@media print{body{margin:0}a{color:inherit;text-decoration:none}}
</style></head><body>
<div class="eyebrow">PoloCustom · Ficha técnica · ${esc(forWho)}</div>
<h1>${esc(o.code)}</h1>
<div class="eyebrow">Generada el ${esc(fmt(new Date()))}</div>
<div class="views">${views.map((v) => `<figure><img src="${esc(encodeURI(v.path))}" alt="Vista ${esc(v.s)}"><figcaption>${esc(v.path)}</figcaption></figure>`).join("")}</div>
<table class="spec">
<tr><td>Prenda</td><td>Polo ${esc(fit.name)} (${esc(fit.blurb.toLowerCase())})</td></tr>
<tr><td>Tela</td><td>${esc(fabric.name)} · ${esc(fabric.weight)}</td></tr>
<tr><td>Color</td><td><span class="sw" style="background:${esc(color.hex)}"></span>${esc(color.name)} <small>${esc(color.hex)}</small></td></tr>
<tr><td>Técnica</td><td>${esc(tech.name + inks)}</td></tr>
<tr><td>Cantidad</td><td>${o.quote.qty} unidades</td></tr>
<tr><td>Entrega</td><td>${due ? `${esc(fmt(due))} (${o.quote.leadDays} días hábiles)` : `${o.quote.leadDays} días hábiles desde la confirmación`}</td></tr>
</table>
<h2>Tallas</h2>
<table><tr><th>Talla</th><th>Largo</th><th>Ancho pecho</th><th>Manga</th><th>Unidades</th></tr>
${SIZES.filter((s) => o.sizes[s]).map((s) => `<tr><td><b>${s}</b></td><td>${fit.measures[s].length} cm</td><td>${fit.measures[s].width} cm</td><td>${fit.measures[s].sleeve} cm</td><td><b>${o.sizes[s]}</b></td></tr>`).join("\n")}
</table>
${sides}
<h2>Control de calidad</h2>
<ul class="qc">${QC_CHECKS.map((q) => `<li>${esc(q)}</li>`).join("")}</ul>
<p><small>Los archivos de la carpeta <b>arte/</b> son los originales que subió el cliente. Las vistas son referencia de color y ubicación, no para imprimir.</small></p>
</body></html>`;
}
