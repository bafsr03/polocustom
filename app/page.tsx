import Image, { type StaticImageData } from "next/image";
import Link from "next/link";
import bordadoImg from "@/assets/tecnicas/bordado.jpg";
import dtfImg from "@/assets/tecnicas/dtf.jpg";
import serigrafiaImg from "@/assets/tecnicas/serigrafia.jpg";
import sublimacionImg from "@/assets/tecnicas/sublimacion.jpg";
import HeroTee from "@/components/HeroTee";
import Words from "@/components/Words";
import { FABRICS, FITS, TECHNIQUES, TIERS } from "@/lib/catalog";
import { soles } from "@/lib/pricing";

const FROM = FITS.regular.price + TECHNIQUES.dtf.zone.S.price;
const MAX_OFF = Math.round(TIERS[TIERS.length - 1].off * 100);
const TECH_PHOTOS: Record<keyof typeof TECHNIQUES, StaticImageData> = {
  dtf: dtfImg,
  serigrafia: serigrafiaImg,
  bordado: bordadoImg,
  sublimacion: sublimacionImg,
};
const delay = (ms: number) => ({ "--reveal-delay": `${ms}ms` }) as React.CSSProperties;

const STEPS = [
  ["Elige la prenda", `Corte boxy, regular u oversize, ${Object.keys(FABRICS).length} telas (incluido algodón Pima) y 10 colores. Tallas con medidas reales.`],
  ["Pon tu diseño", "Arrastra tu logo sobre el polo en 3D o sobre el molde plano, en centímetros reales. Descarga la foto o un video 360° para tus redes."],
  ["Recíbelo", "Pagas con Mercado Pago o coordinas por WhatsApp. Un taller certificado lo produce y lo revisamos prenda por prenda."],
];

const STATS = [
  { label: "Precio desde", value: soles(FROM).replace(".00", ""), bg: "bg-paper" },
  { label: "Pedido mínimo", value: "1 polo", bg: "bg-peach" },
  { label: "Descuento por volumen", value: `−${MAX_OFF}%`, bg: "bg-apricot" },
  { label: "Días hábiles de producción", value: "3–5", bg: "bg-[#f6d9c4]" },
];

export default function Home() {
  return (
    <main>
      {/* Hero: full bleed under the header, the garment turning on clay. */}
      <section className="relative -mt-14 h-[100svh] min-h-[640px] overflow-hidden bg-clay text-paper">
        <div className="absolute inset-x-0 bottom-[40%] top-14 md:inset-y-0 md:left-[34%] md:right-0">
          <HeroTee />
        </div>
        <div className="pointer-events-none absolute inset-x-0 bottom-0 px-5 pb-8 md:px-12 md:pb-14">
          <p className="label mb-5 !text-paper/75" data-reveal>
            Polos personalizados · Lima, Perú
          </p>
          <Words as="h1" text={"Tu diseño,\nen un polo real."} className="display max-w-[1150px] text-[clamp(44px,7.2vw,112px)]" />
          <div className="mt-7 flex flex-wrap items-end justify-between gap-6">
            <p className="max-w-[440px] text-[16px] leading-relaxed text-paper/85" data-reveal style={delay(250)}>
              Sube tu logo o tu arte, colócalo en un polo 3D y míralo antes de pedirlo. Desde una unidad hasta cientos, producido por talleres certificados.
            </p>
            <div className="pointer-events-auto flex flex-wrap gap-2.5" data-reveal style={delay(380)}>
              <Link href="/studio" className="btn btn-primary btn-arrow">
                Diseñar mi polo
              </Link>
              <Link href="/talleres" className="btn border border-paper/40 text-paper hover:border-paper">
                Tengo un taller
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Statement */}
      <section className="mx-auto max-w-[1400px] px-5 pb-24 pt-28 md:px-12 md:pb-36 md:pt-40">
        <Words
          as="p"
          mode="fade"
          text="Diseñas en 3D con tu propio arte. Lo producimos con talleres certificados y revisamos cada prenda antes de que llegue a ti."
          className="max-w-[1000px] font-display text-[clamp(28px,4.2vw,58px)] leading-[1.08]"
        />
      </section>

      <section className="pb-14 text-center md:pb-20">
        <p className="text-[13px] text-mute" data-reveal>
          Estampado y bordado
        </p>
        <Words as="h2" text="Técnicas" className="title-caps mt-3 text-[clamp(52px,11vw,150px)]" />
      </section>

      {/* Techniques: one photo per column under a warm tint, over the satin light while photos load. */}
      <section className="satin text-paper">
        <div className="grid min-h-[86svh] md:grid-cols-4">
          {Object.values(TECHNIQUES).map((t, i) => (
            <div
              key={t.id}
              tabIndex={0}
              className="group relative isolate flex flex-col items-center justify-center gap-3 overflow-hidden border-paper/20 px-6 py-16 text-center outline-none max-md:border-b md:border-l md:first:border-l-0"
            >
              <Image
                src={TECH_PHOTOS[t.id]}
                alt=""
                fill
                placeholder="blur"
                // Tall, narrow columns: a landscape photo covers them by height (86svh × 16:9 ≈ 155vh wide).
                sizes="(min-width: 768px) 155vh, 100vw"
                className="-z-20 object-cover transition-transform duration-[1200ms] ease-[var(--ease-out)] group-hover:scale-[1.04] group-focus:scale-[1.04]"
              />
              <div
                aria-hidden
                className="absolute inset-0 -z-10 bg-[linear-gradient(180deg,rgb(82_26_9/0.55)_0%,rgb(122_42_16/0.42)_45%,rgb(40_12_4/0.72)_100%)] transition-opacity duration-700 group-hover:opacity-90 group-focus:opacity-90"
              />
              <h3 className="title-caps text-[clamp(28px,2.5vw,40px)]" data-reveal style={delay(i * 90)}>
                {t.name}
              </h3>
              <p className="font-mono text-[11px] uppercase tracking-[0.08em] text-paper/80" data-reveal style={delay(i * 90 + 80)}>
                Desde {t.minQty} {t.minQty === 1 ? "unidad" : "unidades"} · {t.leadDays} días
              </p>
              <span
                aria-hidden
                className="mt-6 grid size-[66px] place-items-center rounded-lg border border-paper/35 max-md:hidden text-[26px] font-light transition-[transform,background-color] duration-500 ease-[var(--ease-out)] group-hover:rotate-45 group-hover:bg-paper/10 group-focus:rotate-45"
              >
                +
              </span>
              <p className="max-w-[260px] text-[14.5px] leading-relaxed text-paper/90 transition-[opacity,transform] duration-700 ease-[var(--ease-out)] md:absolute md:bottom-16 md:translate-y-3 md:opacity-0 md:group-hover:translate-y-0 md:group-hover:opacity-100 md:group-focus:translate-y-0 md:group-focus:opacity-100">
                {t.blurb}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* How it works */}
      <section className="mx-auto max-w-[1400px] px-5 py-24 md:px-12 md:py-36">
        <p className="label !text-ink" data-reveal>
          Cómo funciona
        </p>
        <Words as="h2" text="Lo que ves es lo que se produce." className="display mt-4 max-w-[900px] text-[clamp(34px,5vw,72px)]" />
        <ol className="mt-16 grid gap-10 md:grid-cols-3 md:gap-8">
          {STEPS.map(([t, d], i) => (
            <li key={t} data-reveal style={delay(i * 120)}>
              <div className="h-px bg-accent" />
              <p className="mt-5 font-display text-[64px] leading-none text-accent-ink">0{i + 1}</p>
              <h3 className="mt-6 font-display text-[24px]">{t}</h3>
              <p className="mt-2 max-w-[380px] text-[15px] leading-relaxed text-mute">{d}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* Why: text on the left, cards that stack as you scroll on the right. */}
      <section className="bg-bone">
        <div className="mx-auto grid max-w-[1400px] gap-12 px-5 py-24 md:grid-cols-[1.2fr_1fr] md:px-12 md:py-32">
          <div className="md:sticky md:top-28 md:self-start">
            <p className="label !text-ink" data-reveal>
              Por qué PoloCustom
            </p>
            <Words
              as="h2"
              mode="fade"
              text="Un estudio 3D, precios claros y talleres que revisamos uno por uno. Sin cotizaciones que demoran días."
              className="mt-4 max-w-[720px] font-display text-[clamp(28px,3.4vw,46px)] leading-[1.1]"
            />
            <Link href="/studio" className="btn btn-primary btn-arrow mt-9" data-reveal>
              Empezar a diseñar
            </Link>
          </div>
          <div className="relative">
            {STATS.map((s, i) => (
              <div
                key={s.label}
                className={`sticky mb-6 rounded-lg px-9 pb-9 pt-10 ${s.bg}`}
                style={{ top: `${110 + i * 26}px` }}
              >
                <div className="h-px bg-accent" />
                <p className="mt-3 font-mono text-[11px] uppercase tracking-[0.08em]">{s.label}</p>
                <p className="mt-10 font-display text-[clamp(54px,7vw,96px)] leading-none">{s.value}</p>
              </div>
            ))}
            <div className="h-[30vh]" aria-hidden />
          </div>
        </div>
      </section>

      {/* Workshops */}
      <section className="bg-ink text-paper">
        <div className="mx-auto grid max-w-[1400px] gap-10 px-5 py-24 md:grid-cols-[1.3fr_1fr] md:items-end md:px-12 md:py-32">
          <div>
            <p className="label !text-paper/60" data-reveal>
              Para talleres, estampadores y operarios
            </p>
            <Words as="h2" text={"Tú produces.\nNosotros traemos los pedidos."} className="display mt-5 text-[clamp(38px,5.4vw,80px)]" />
          </div>
          <div data-reveal style={delay(200)}>
            <p className="text-[16px] leading-relaxed text-paper/75">
              Pedidos con diseño listo para imprimir, ficha técnica con medidas y pago por cada trabajo. Certifícate y recibe trabajos según tu capacidad.
            </p>
            <Link href="/talleres" className="btn btn-primary btn-arrow mt-7">
              Quiero ser partner
            </Link>
          </div>
        </div>
      </section>

      <footer className="overflow-hidden bg-paper">
        <div className="mx-auto max-w-[1400px] px-5 pt-16 md:px-12">
          <div className="flex flex-wrap justify-between gap-6 text-[12.5px] uppercase tracking-[0.04em] [font-stretch:115%]">
            <p className="text-mute">Polos personalizados · Lima, Perú</p>
            <nav className="flex flex-wrap gap-6" aria-label="Pie de página">
              <Link href="/studio" className="link-draw">
                Diseñar
              </Link>
              <Link href="/seguimiento" className="link-draw">
                Seguir mi pedido
              </Link>
              <Link href="/talleres" className="link-draw">
                Talleres
              </Link>
              <Link href="/portal" className="link-draw">
                Portal partners
              </Link>
            </nav>
          </div>
          <p className="title-caps mt-14 translate-y-[12%] whitespace-nowrap text-center text-[clamp(34px,10.2vw,158px)] leading-none" aria-hidden>
            PoloCustom
          </p>
        </div>
      </footer>
    </main>
  );
}
