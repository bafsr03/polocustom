"use client";

import { useState } from "react";
import { soles } from "@/lib/pricing";

/** Rough monthly billings for a workshop at a given weekly volume. Includes garment and supplies. */
export default function Earnings({ perPiece }: { perPiece: number }) {
  const [week, setWeek] = useState(40);
  const month = Math.round(week * perPiece * 4.3);
  return (
    <div className="rounded-lg bg-paper/[0.08] px-7 pb-7 pt-6 ring-1 ring-paper/20 backdrop-blur-sm">
      <div className="h-px bg-accent" />
      <label className="mt-4 block">
        <span className="flex items-baseline justify-between">
          <span className="font-mono text-[11px] uppercase tracking-[0.08em] text-paper/75">Polos por semana</span>
          <span className="font-display text-[22px]">{week}</span>
        </span>
        <input type="range" min={10} max={300} step={10} value={week} onChange={(e) => setWeek(Number(e.target.value))} className="mt-3 w-full" aria-label="Polos por semana" />
      </label>
      <p className="mt-8 font-mono text-[11px] uppercase tracking-[0.08em] text-paper/75">Facturación estimada al mes</p>
      <p className="mt-2 font-display text-[clamp(44px,6vw,76px)] leading-none">{soles(month).replace(".00", "")}</p>
      <p className="mt-5 text-[13px] leading-relaxed text-paper/65">
        Promedio de {soles(perPiece)} por polo terminado y estampado (prenda e insumos incluidos). Depende de los pedidos y de tu capacidad; no es un ingreso garantizado.
      </p>
    </div>
  );
}
