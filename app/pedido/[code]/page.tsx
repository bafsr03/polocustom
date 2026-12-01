import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import KeepOrder from "@/components/orders/KeepOrder";
import { btn, Chip, fmtDate, Mockup, WhatsAppLink } from "@/components/ui";
import { colorById, FABRICS, FITS, SHIPPING, SIZES, TECHNIQUES } from "@/lib/catalog";
import { dueDate, getOrder, settle } from "@/lib/orders";
import { soles } from "@/lib/pricing";
import { ORDER_FLOW, ORDER_STATUS } from "@/lib/types";
import { payOrder } from "./actions";

export const metadata: Metadata = { title: "Tu pedido", robots: { index: false } };

export default async function OrderPage({ params, searchParams }: PageProps<"/pedido/[code]">) {
  const { code } = await params;
  const { nuevo } = await searchParams;
  let order = await getOrder(code);
  // A mistyped or old link: send them to tracking with the code prefilled rather than a dead end.
  if (!order) redirect(`/seguimiento?codigo=${encodeURIComponent(code.slice(0, 40))}`);

  // Back from Mercado Pago before the webhook arrived: ask Mercado Pago directly.
  if (order.status === "por_pagar" && process.env.MP_ACCESS_TOKEN) {
    try {
      if (await settle(order.code)) order = (await getOrder(code))!;
    } catch (err) {
      console.error(err);
    }
  }

  const s = ORDER_STATUS[order.status];
  const step = ORDER_FLOW.indexOf(order.status);
  const due = dueDate(order);
  const wa = process.env.NEXT_PUBLIC_WHATSAPP;
  const d = order.design;

  return (
    <main className="mx-auto max-w-[1100px] px-4 py-10 md:px-6 md:py-14">
      {nuevo && (
        <div className="mb-8 rounded-2xl bg-good/10 px-5 py-4 text-[15px] text-good">
          <b>¡Pedido recibido!</b> Guarda este enlace para seguirlo. {order.status === "cotizacion" ? "Te escribimos por WhatsApp para confirmar y coordinar el pago." : ""}
        </div>
      )}
      <p className="label">Pedido</p>
      <div className="mt-1 flex flex-wrap items-center gap-3">
        <h1 className="text-[clamp(30px,5vw,48px)] font-display tracking-tight">{order.code}</h1>
        <Chip tone={s.tone}>{s.label}</Chip>
      </div>
      <p className="mt-2 max-w-[560px] text-[16px] text-ink/75">{s.customer}</p>

      {step >= 0 && (
        <ol className="mt-8 grid grid-cols-7 gap-1">
          {ORDER_FLOW.map((st, i) => (
            <li key={st}>
              <div className={`h-1.5 rounded-full ${i <= step ? "bg-accent" : "bg-ink/10"}`} />
              <p className={`mt-2 hidden text-[11.5px] md:block ${i <= step ? "text-ink" : "text-mute"}`}>{ORDER_STATUS[st].label}</p>
            </li>
          ))}
        </ol>
      )}

      <div className="mt-10 grid gap-8 lg:grid-cols-[1fr_380px]">
        <div className="grid grid-cols-2 gap-3">
          <Mockup src={order.mockups.front} color={d.color} alt="Frente" className="aspect-[4/5] w-full rounded-2xl" />
          {order.mockups.back ? (
            <Mockup src={order.mockups.back} color={d.color} alt="Espalda" className="aspect-[4/5] w-full rounded-2xl" />
          ) : (
            <div className="grid aspect-[4/5] place-items-center rounded-2xl border border-dashed border-line text-[13px] text-mute">Espalda sin diseño</div>
          )}
        </div>

        <aside className="space-y-5">
          <div className="rounded-2xl border border-line bg-paper p-5">
            <p className="text-[15px] font-semibold">
              Polo {FITS[d.fit].name} · {colorById(d.color).name}
            </p>
            <p className="text-[13.5px] text-mute">
              {FABRICS[d.fabric].name} · {TECHNIQUES[d.technique].name}
            </p>
            <p className="mt-2 font-mono text-[13px]">
              {SIZES.filter((z) => order.sizes[z])
                .map((z) => `${order.sizes[z]} × ${z}`)
                .join("   ")}
            </p>
            <dl className="mt-4 space-y-1 border-t border-line pt-3 text-[14px]">
              <Row k={`${order.quote.qty} × ${soles(order.quote.unit)}${order.quote.setup ? ` + ${soles(order.quote.setup)}` : ""}`} v={soles(order.quote.subtotal)} />
              <Row k={SHIPPING[order.ship].name} v={order.quote.shipping ? soles(order.quote.shipping) : "Gratis"} />
              <Row k="Total" v={soles(order.quote.total)} strong />
            </dl>
          </div>

          <div className="rounded-2xl border border-line bg-paper p-5 text-[14px]">
            <Row k="Creado" v={fmtDate(order.createdAt, true)} />
            <Row k="Producción" v={`${order.quote.leadDays} días hábiles`} />
            {due && <Row k="Listo aprox." v={fmtDate(due)} />}
            <Row k="Pago" v={order.payment.status === "pagado" ? "Confirmado" : order.payment.method === "mercadopago" ? "Pendiente" : "Por coordinar"} />
          </div>

          {order.status === "por_pagar" && process.env.MP_ACCESS_TOKEN && (
            <form action={payOrder}>
              <input type="hidden" name="code" value={order.code} />
              <button className={`${btn.primary} w-full`}>Pagar {soles(order.quote.total)} con Mercado Pago</button>
            </form>
          )}
          <KeepOrder code={order.code} url={`${(process.env.SITE_URL ?? "https://polocustom.vercel.app").replace(/\/$/, "")}/pedido/${order.code}`} />
          {wa && (
            <WhatsAppLink phone={wa} text={`Hola, consulto por mi pedido ${order.code}`} className={`${btn.ghost} w-full`}>
              Escribir por WhatsApp
            </WhatsAppLink>
          )}
          <Link href="/studio" className="block text-center text-[13.5px] text-mute hover:text-ink">
            Diseñar otro polo
          </Link>
        </aside>
      </div>
    </main>
  );
}

function Row({ k, v, strong }: { k: string; v: string; strong?: boolean }) {
  return (
    <div className={`flex justify-between gap-4 py-0.5 ${strong ? "pt-1.5 text-[16px] font-bold" : ""}`}>
      <dt className={strong ? "" : "text-mute"}>{k}</dt>
      <dd className={strong ? "" : "font-mono text-[13px]"}>{v}</dd>
    </div>
  );
}
