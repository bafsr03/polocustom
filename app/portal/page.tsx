import type { Metadata } from "next";
import Link from "next/link";
import { btn, Chip, Empty, fmtDate, Mockup, Stat } from "@/components/ui";
import { colorById, FITS, SIZES, TECHNIQUES } from "@/lib/catalog";
import { dueDate, listOrders } from "@/lib/orders";
import { currentPartner } from "@/lib/partners";
import { soles } from "@/lib/pricing";
import { ORDER_STATUS, PARTNER_KIND, PARTNER_STATUS, type Order } from "@/lib/types";
import { jobAction, signOut, toggleAccepting } from "./actions";
import SignIn from "./SignIn";
import Words from "@/components/Words";

export const metadata: Metadata = { title: "Portal de partners", robots: { index: false } };

export default async function Portal() {
  const partner = await currentPartner();
  if (!partner) {
    return (
      <main className="grid min-h-[calc(100svh-56px)] md:grid-cols-[1.1fr_1fr]">
        <section className="satin flex flex-col justify-end px-5 pb-12 pt-16 text-paper md:px-12 md:pb-16">
          <p className="label !text-paper/70" data-reveal>
            Portal de partners
          </p>
          <Words as="h1" text={"Tus trabajos,\nen un solo lugar."} className="display mt-5 text-[clamp(40px,5.6vw,88px)]" />
          <p className="mt-6 max-w-[460px] text-[16px] leading-relaxed text-paper/85" data-reveal>
            Acepta pedidos, descarga los archivos y la ficha técnica, marca avances y revisa lo que tienes por cobrar.
          </p>
        </section>
        <section className="flex flex-col justify-center bg-bone px-5 py-14 md:px-14">
          <div className="mx-auto w-full max-w-[420px]" data-reveal>
            <div className="h-px bg-accent" />
            <h2 className="mt-5 font-display text-[28px]">Entrar</h2>
            <p className="mt-1 text-[14.5px] text-mute">Con el código y la clave que te enviamos al certificarte.</p>
            <div className="mt-7">
              <SignIn />
            </div>
            <p className="mt-8 border-t border-line pt-5 text-[14px] text-mute">
              ¿Aún no eres partner?{" "}
              <Link href="/talleres#postular" className="link-draw font-medium text-ink">
                Postula tu taller
              </Link>
            </p>
          </div>
        </section>
      </main>
    );
  }

  const jobs = (await listOrders()).filter((o) => o.partnerId === partner.id);
  const offers = jobs.filter((o) => o.status === "asignado");
  const active = jobs.filter((o) => o.status === "en_produccion");
  const review = jobs.filter((o) => o.status === "control_calidad");
  const done = jobs.filter((o) => ["listo", "enviado", "entregado"].includes(o.status));
  const owed = [...review, ...done].filter((o) => !o.partnerPaidAt).reduce((n, o) => n + o.quote.payout, 0);
  const paid = done.filter((o) => o.partnerPaidAt).reduce((n, o) => n + o.quote.payout, 0);
  const load = [...offers, ...active].reduce((n, o) => n + o.quote.qty, 0);
  const st = PARTNER_STATUS[partner.status];

  return (
    <main>
      <section className="bg-ink text-paper">
        <div className="mx-auto flex max-w-[1300px] flex-wrap items-end justify-between gap-6 px-5 pb-10 pt-12 md:px-12 md:pb-14 md:pt-16">
          <div>
            <p className="label !text-paper/60">
              {partner.code} · {PARTNER_KIND[partner.kind].name}
            </p>
            <Words as="h1" text={partner.business} className="display mt-4 text-[clamp(34px,5vw,72px)]" />
            <div className="mt-4 flex items-center gap-2">
              <Chip tone={st.tone}>{st.label}</Chip>
              {partner.rating ? <Chip>★ {partner.rating.toFixed(1)}</Chip> : null}
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {partner.status === "certificado" && (
              <form action={toggleAccepting}>
                <button className={partner.accepting ? "btn border border-paper/35 text-paper hover:border-paper" : btn.primary}>
                  {partner.accepting ? "Pausar pedidos" : "Recibir pedidos"}
                </button>
              </form>
            )}
            <form action={signOut}>
              <button className="btn border border-paper/35 text-paper hover:border-paper">Salir</button>
            </form>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-[1300px] px-5 pb-24 md:px-12">
        {partner.status === "pausado" && <p className="mt-8 rounded-lg bg-apricot/40 px-4 py-3 text-[14px]">Tu cuenta está en pausa. Escríbenos para reactivarla.</p>}
        {partner.status === "certificado" && !partner.accepting && (
          <p className="mt-8 rounded-lg bg-apricot/40 px-4 py-3 text-[14px]">Pausaste los pedidos nuevos. Actívalos cuando tengas espacio.</p>
        )}

        <div className="mt-8 grid grid-cols-2 gap-3 lg:grid-cols-4" data-reveal>
          <Stat label="Carga actual" value={`${load} / ${partner.capacityWeek}`} sub="polos esta semana" />
          <Stat label="Nuevas ofertas" value={offers.length} sub="por aceptar" className="bg-peach" />
          <Stat label="Por cobrar" value={soles(owed)} sub="en control de calidad o entregado" className="bg-apricot" />
          <Stat label="Cobrado" value={soles(paid)} sub="histórico" className="bg-[#f6d9c4]" />
        </div>

        <Section title="Nuevas ofertas" count={offers.length} hint="Revisa la ficha y acepta solo si puedes cumplir la fecha.">
          {offers.length ? offers.map((o) => <Job key={o.code} o={o} actions={[["en_produccion", "Aceptar", true], ["confirmado", "Rechazar", false]]} />) : <Empty>Sin ofertas nuevas por ahora.</Empty>}
        </Section>
        <Section title="En producción" count={active.length}>
          {active.length ? active.map((o) => <Job key={o.code} o={o} actions={[["control_calidad", "Terminé: enviar a control de calidad", true]]} />) : <Empty>Nada en producción.</Empty>}
        </Section>
        {(review.length > 0 || done.length > 0) && (
          <Section title="Entregados" count={review.length + done.length}>
            {[...review, ...done].map((o) => (
              <Job key={o.code} o={o} actions={[]} />
            ))}
          </Section>
        )}
      </div>
    </main>
  );
}

function Section({ title, count, hint, children }: { title: string; count: number; hint?: string; children: React.ReactNode }) {
  return (
    <section className="mt-16" data-reveal>
      <div className="flex items-end justify-between gap-4 border-b border-line pb-4">
        <h2 className="title-caps text-[clamp(24px,3vw,40px)]">{title}</h2>
        <span className="font-mono text-[12px] text-mute">{String(count).padStart(2, "0")}</span>
      </div>
      {hint && <p className="mt-3 text-[14px] text-mute">{hint}</p>}
      <div className="mt-5 grid gap-3">{children}</div>
    </section>
  );
}

function Job({ o, actions }: { o: Order; actions: [string, string, boolean][] }) {
  const due = dueDate(o);
  const s = ORDER_STATUS[o.status];
  return (
    <article className="grid gap-5 rounded-lg bg-paper p-4 transition-shadow duration-500 ease-[var(--ease-out)] hover:shadow-[0_14px_40px_-24px_rgb(46_20_20/0.5)] sm:grid-cols-[96px_1fr_auto] sm:items-center">
      <Mockup src={o.mockups.front} color={o.design.color} alt="" className="aspect-[4/5] w-24 rounded-md" />
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <Link href={`/portal/trabajo/${o.code}`} className="font-mono text-[14px] font-semibold underline-offset-2 hover:underline">
            {o.code}
          </Link>
          <Chip tone={s.tone}>{s.label}</Chip>
          {o.partnerPaidAt && <Chip tone="good">Pagado</Chip>}
        </div>
        <p className="mt-1.5 font-display text-[17px]">
          {o.quote.qty} polos {FITS[o.design.fit].name.toLowerCase()} · {colorById(o.design.color).name} · {TECHNIQUES[o.design.technique].name}
        </p>
        <p className="font-mono text-[12.5px] text-mute">
          {SIZES.filter((z) => o.sizes[z])
            .map((z) => `${o.sizes[z]}${z}`)
            .join(" · ")}
          {due ? ` · entrega ${fmtDate(due)}` : ""}
        </p>
      </div>
      <div className="flex flex-col items-start gap-2 sm:items-end">
        <p className="font-display text-[26px] leading-none">{soles(o.quote.payout)}</p>
        <div className="flex flex-wrap gap-2">
          <Link href={`/portal/trabajo/${o.code}`} className={btn.small}>
            Ficha técnica
          </Link>
          {actions.map(([to, label, primary]) => (
            <form key={to} action={jobAction}>
              <input type="hidden" name="code" value={o.code} />
              <input type="hidden" name="to" value={to} />
              <button className={primary ? "btn btn-primary btn-sm" : btn.small}>{label}</button>
            </form>
          ))}
        </div>
      </div>
    </article>
  );
}
