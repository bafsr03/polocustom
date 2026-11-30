import type { Metadata } from "next";
import Link from "next/link";
import ApplyForm from "@/components/partners/ApplyForm";
import Earnings from "@/components/partners/Earnings";
import Words from "@/components/Words";
import { FABRICS, FITS, TECHNIQUES } from "@/lib/catalog";
import { PARTNER_KIND, type PartnerKind } from "@/lib/types";

export const metadata: Metadata = {
  title: "Partners: talleres y operarios",
  description: "Certifica tu taller de Gamarra con PoloCustom y recibe pedidos de polos personalizados con diseño listo, ficha técnica y pago por trabajo.",
};

// A typical job: regular tee, 20/1 jersey, medium DTF print. What the workshop is paid per piece.
const PER_PIECE = FITS.regular.cost + FABRICS.jersey20.cost + TECHNIQUES.dtf.zone.M.cost;

const STEPS = [
  ["Postula", "Completa el formulario con tu capacidad, técnicas y máquinas. Toma 3 minutos."],
  ["Visita", "Te escribimos por WhatsApp y visitamos tu taller en Gamarra para conocer tu proceso."],
  ["Muestra de prueba", "Producimos un lote corto pagado. Revisamos medidas, centrado del estampado, costuras y acabado."],
  ["Certificado", "Recibes tu código y clave del portal. Te llegan pedidos según tu capacidad, y tú decides si los aceptas."],
];

const GET = [
  ["Pedidos sin salir a vender", "Nosotros hacemos el marketing, atendemos al cliente y cobramos. Tú te enfocas en producir."],
  ["Archivos listos para imprimir", "Cada trabajo llega con el arte original, vistas 3D y la posición exacta en centímetros."],
  ["Ficha técnica clara", "Prenda, tela, color, tallas, técnica y fecha de entrega en una sola hoja imprimible."],
  ["Pago por trabajo", "Ves cuánto ganas antes de aceptar. Te pagamos por Yape o transferencia al aprobar control de calidad."],
  ["Trabajos a tu medida", "Indicas tu capacidad semanal y tu pedido mínimo. Puedes pausar cuando estés lleno."],
  ["Crece con tu calificación", "Los talleres mejor calificados reciben más pedidos y los de mayor volumen."],
];

const FAQ = [
  ["¿Cuánto cuesta afiliarse?", "Nada. No cobramos inscripción ni mensualidad. Ganamos un margen sobre el precio al cliente; tú ves tu pago fijo por cada trabajo antes de aceptarlo."],
  ["¿Necesito RUC?", "Para empezar no es obligatorio, pero lo pediremos para trabajos grandes o para empresas que necesitan factura."],
  ["¿Quién pone la prenda?", "Los talleres de confección entregan el polo terminado. Si solo estampas o bordas, coordinamos la prenda lisa con otro partner."],
  ["¿Y si no puedo con un pedido?", "Lo rechazas desde el portal y pasa a otro taller. Rechazar no te penaliza; incumplir una fecha aceptada, sí."],
];

const delay = (ms: number) => ({ "--reveal-delay": `${ms}ms` }) as React.CSSProperties;

export default function Talleres() {
  return (
    <main>
      {/* Hero: full bleed satin under the header, the earnings calculator alongside. */}
      <section className="satin relative -mt-14 text-paper">
        <div className="mx-auto grid min-h-[100svh] max-w-[1400px] items-end gap-10 px-5 pb-12 pt-28 md:px-12 md:pb-16 lg:grid-cols-[1.35fr_1fr]">
          <div>
            <p className="label !text-paper/70" data-reveal>
              Para talleres, estampadores y operarios de Gamarra
            </p>
            <Words as="h1" text={"Tu taller,\nlleno de pedidos."} className="display mt-5 text-[clamp(46px,7.6vw,118px)]" />
            <p className="mt-7 max-w-[540px] text-[16.5px] leading-relaxed text-paper/85" data-reveal style={delay(250)}>
              Conectamos a quienes buscan polos personalizados con talleres certificados de Gamarra. Tú produces; nosotros traemos al cliente, el diseño listo y el cobro.
            </p>
            <div className="mt-8 flex flex-wrap gap-2.5" data-reveal style={delay(380)}>
              <a href="#postular" className="btn btn-primary btn-arrow">
                Postular mi taller
              </a>
              <Link href="/portal" className="btn border border-paper/40 text-paper hover:border-paper">
                Ya soy partner
              </Link>
            </div>
          </div>
          <div data-reveal style={delay(300)}>
            <Earnings perPiece={PER_PIECE} />
          </div>
        </div>
      </section>

      {/* Statement */}
      <section className="mx-auto max-w-[1400px] px-5 pb-20 pt-28 md:px-12 md:pb-28 md:pt-40">
        <Words
          as="p"
          mode="fade"
          text="Sin salir a vender, sin cobrar a nadie. Recibes trabajos con el arte listo, las medidas exactas y tu pago fijo antes de aceptar."
          className="max-w-[1000px] font-display text-[clamp(28px,4.2vw,58px)] leading-[1.08]"
        />
      </section>

      {/* Who */}
      <section className="pb-24 md:pb-32">
        <div className="text-center">
          <p className="text-[13px] text-mute" data-reveal>
            A quién buscamos
          </p>
          <Words as="h2" text="Partners" className="title-caps mt-3 text-[clamp(52px,11vw,150px)]" />
        </div>
        <div className="mx-auto mt-14 grid max-w-[1400px] border-y border-line md:grid-cols-5">
          {(Object.keys(PARTNER_KIND) as PartnerKind[]).map((k, i) => (
            <div key={k} className="border-line px-6 py-10 max-md:border-b max-md:last:border-b-0 md:border-l md:first:border-l-0 md:py-14" data-reveal style={delay(i * 80)}>
              <p className="font-mono text-[11px] uppercase tracking-[0.08em] text-accent-ink">0{i + 1}</p>
              <h3 className="mt-8 font-display text-[22px] leading-tight">{PARTNER_KIND[k].name}</h3>
              <p className="mt-3 text-[14.5px] leading-relaxed text-mute">{PARTNER_KIND[k].blurb}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Certification */}
      <section className="bg-paper">
        <div className="mx-auto max-w-[1400px] px-5 py-24 md:px-12 md:py-32">
          <p className="label !text-ink" data-reveal>
            Certificación
          </p>
          <Words as="h2" text="Cómo te certificas." className="display mt-4 text-[clamp(34px,5vw,72px)]" />
          <ol className="mt-16 grid gap-10 md:grid-cols-4 md:gap-8">
            {STEPS.map(([t, d], i) => (
              <li key={t} data-reveal style={delay(i * 110)}>
                <div className="h-px bg-accent" />
                <p className="mt-5 font-display text-[60px] leading-none text-accent-ink">0{i + 1}</p>
                <h3 className="mt-6 font-display text-[22px]">{t}</h3>
                <p className="mt-2 text-[15px] leading-relaxed text-mute">{d}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* What you get */}
      <section className="bg-ink text-paper">
        <div className="mx-auto grid max-w-[1400px] gap-12 px-5 py-24 md:grid-cols-[1fr_1.4fr] md:px-12 md:py-32">
          <div className="md:sticky md:top-28 md:self-start">
            <p className="label !text-paper/60" data-reveal>
              Lo que recibes
            </p>
            <Words as="h2" text={"Tú produces.\nDel resto nos\nencargamos."} className="display mt-5 text-[clamp(36px,4.6vw,68px)]" />
          </div>
          <ul className="divide-y divide-paper/15 border-y border-paper/15">
            {GET.map(([t, d], i) => (
              <li key={t} className="grid gap-2 py-7 sm:grid-cols-[56px_1fr]" data-reveal style={delay(i * 60)}>
                <span className="font-mono text-[11px] uppercase tracking-[0.08em] text-accent">0{i + 1}</span>
                <div>
                  <h3 className="font-display text-[22px]">{t}</h3>
                  <p className="mt-2 max-w-[520px] text-[15px] leading-relaxed text-paper/70">{d}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Apply */}
      <section id="postular" className="scroll-mt-20 bg-bone">
        <div className="mx-auto grid max-w-[1400px] gap-12 px-5 py-24 md:px-12 md:py-32 lg:grid-cols-[1fr_1.5fr]">
          <div>
            <p className="label !text-ink" data-reveal>
              Postula
            </p>
            <Words as="h2" text="Únete a la red." className="display mt-4 text-[clamp(34px,4.6vw,64px)]" />
            <p className="mt-5 max-w-[420px] text-[16px] leading-relaxed text-mute" data-reveal>
              Revisamos cada postulación a mano. Si tu taller encaja, te escribimos para coordinar la visita.
            </p>
            <div className="mt-12 border-t border-line" data-reveal>
              {FAQ.map(([q, a]) => (
                <details key={q} className="group border-b border-line">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-6 py-5 font-display text-[17px] [&::-webkit-details-marker]:hidden">
                    {q}
                    <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-md border border-line text-[18px] font-light transition-transform duration-500 ease-[var(--ease-out)] group-open:rotate-45">
                      +
                    </span>
                  </summary>
                  <p className="pb-6 pr-14 text-[15px] leading-relaxed text-mute">{a}</p>
                </details>
              ))}
            </div>
          </div>
          <div data-reveal style={delay(150)}>
            <ApplyForm />
          </div>
        </div>
      </section>
    </main>
  );
}
