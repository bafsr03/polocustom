// The job sheet a workshop produces from: garment spec, sizes, every print placement in cm and the files.
import { Mockup, fmtDate } from "@/components/ui";
import { colorById, FABRICS, FITS, SIDE_LABEL, SIDES, SIZES, TECHNIQUES } from "@/lib/catalog";
import { layerHeight, sideExtent } from "@/lib/design";
import { dueDate } from "@/lib/orders";
import type { Order } from "@/lib/types";

const QC = [
  "Medidas de largo y ancho dentro de ±1 cm de la tabla",
  "Estampado centrado y a la altura indicada (medir desde el hombro)",
  "Colores fieles a las vistas; sin manchas, grietas ni fantasmas",
  "Costuras parejas, sin hilos sueltos; cuello sin deformar",
  "Planchado, doblado y embolsado individual con etiqueta de talla",
];

const where = (x: number, y: number) => {
  const side = Math.abs(x) < 0.5 ? "centrado" : `${Math.abs(x).toFixed(1)} cm a la ${x > 0 ? "derecha" : "izquierda"} del centro`;
  return `${side}; centro del diseño a ${y.toFixed(1)} cm bajo el hombro`;
};

export default function TechSheet({ o }: { o: Order }) {
  const d = o.design;
  const fit = FITS[d.fit];
  const color = colorById(d.color);
  const tech = TECHNIQUES[d.technique];
  const due = dueDate(o);

  return (
    <div className="space-y-8">
      <div className="grid gap-6 md:grid-cols-[1fr_1fr_1.2fr]">
        <Mockup src={o.mockups.front} color={d.color} alt="Vista frente" className="aspect-[4/5] w-full rounded-2xl" />
        {o.mockups.back ? (
          <Mockup src={o.mockups.back} color={d.color} alt="Vista espalda" className="aspect-[4/5] w-full rounded-2xl" />
        ) : (
          <div className="grid aspect-[4/5] place-items-center rounded-2xl border border-dashed border-line text-[13px] text-mute">Espalda lisa</div>
        )}
        <dl className="divide-y divide-line rounded-2xl border border-line bg-paper text-[14px]">
          <Spec k="Prenda" v={`Polo ${fit.name} (${fit.blurb.toLowerCase()})`} />
          <Spec k="Tela" v={`${FABRICS[d.fabric].name} · ${FABRICS[d.fabric].weight}`} />
          <Spec
            k="Color"
            v={
              <span className="inline-flex items-center gap-2">
                <span className="size-4 rounded-full border border-black/15" style={{ background: color.hex }} />
                {color.name} <span className="font-mono text-[12px] text-mute">{color.hex}</span>
              </span>
            }
          />
          <Spec k="Técnica" v={`${tech.name}${tech.perInk ? ` · ${SIDES.filter((s) => d.sides[s].length).map((s) => `${SIDE_LABEL[s]} ${d.inks[s]} tinta(s)`).join(", ")}` : ""}`} />
          <Spec k="Cantidad" v={`${o.quote.qty} unidades`} />
          <Spec k="Entrega" v={due ? `${fmtDate(due)} (${o.quote.leadDays} días hábiles)` : `${o.quote.leadDays} días hábiles desde la confirmación`} />
        </dl>
      </div>

      <section>
        <h3 className="label mb-2">Tallas</h3>
        <table className="w-full overflow-hidden rounded-2xl border border-line bg-paper text-left text-[14px]">
          <thead className="bg-bone/60 font-mono text-[11.5px] uppercase tracking-wider text-mute">
            <tr>
              <th className="px-4 py-2">Talla</th>
              <th className="px-4 py-2">Largo</th>
              <th className="px-4 py-2">Ancho pecho</th>
              <th className="px-4 py-2">Manga</th>
              <th className="px-4 py-2 text-right">Unidades</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {SIZES.filter((s) => o.sizes[s]).map((s) => (
              <tr key={s}>
                <td className="px-4 py-2 font-semibold">{s}</td>
                <td className="px-4 py-2 font-mono">{fit.measures[s].length} cm</td>
                <td className="px-4 py-2 font-mono">{fit.measures[s].width} cm</td>
                <td className="px-4 py-2 font-mono">{fit.measures[s].sleeve} cm</td>
                <td className="px-4 py-2 text-right font-mono font-semibold">{o.sizes[s]}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      {SIDES.filter((s) => d.sides[s].length).map((s) => (
        <section key={s}>
          <h3 className="label mb-2">
            {SIDE_LABEL[s]} · área total {sideExtent(d.sides[s]).toFixed(1)} cm
          </h3>
          <div className="divide-y divide-line rounded-2xl border border-line bg-paper">
            {d.sides[s].map((l, i) => (
              <div key={l.id} className="grid gap-2 px-4 py-3 text-[14px] sm:grid-cols-[28px_1fr_auto] sm:items-center">
                <span className="font-mono text-[12px] text-mute">{String(i + 1).padStart(2, "0")}</span>
                <div>
                  <p className="font-semibold">
                    {l.kind === "image" ? l.name ?? "Arte" : `Texto “${l.text}”`}{" "}
                    <span className="font-mono text-[12.5px] font-normal text-mute">
                      {l.w.toFixed(1)} × {layerHeight(l).toFixed(1)} cm{l.rot ? ` · girado ${l.rot}°` : ""}
                    </span>
                  </p>
                  <p className="text-[13px] text-mute">
                    {where(l.x, l.y)}
                    {l.kind === "text" ? ` · fuente ${l.font} · color ${l.fill}` : ""}
                  </p>
                </div>
                {l.src && (
                  <a href={l.src} download target="_blank" rel="noreferrer" className="no-print inline-flex h-8 items-center rounded-md border border-line px-3 text-[13px] font-semibold hover:border-ink/40">
                    Descargar archivo
                  </a>
                )}
              </div>
            ))}
          </div>
        </section>
      ))}

      <section>
        <h3 className="label mb-2">Control de calidad</h3>
        <ul className="grid gap-1.5 rounded-2xl border border-line bg-paper p-4 text-[14px]">
          {QC.map((q) => (
            <li key={q} className="flex gap-3">
              <span className="mt-0.5 size-4 shrink-0 rounded border border-ink/30" />
              {q}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function Spec({ k, v }: { k: string; v: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[96px_1fr] gap-3 px-4 py-2.5">
      <dt className="label pt-0.5">{k}</dt>
      <dd>{v}</dd>
    </div>
  );
}
