import Link from "next/link";
import { btn, Chip, Empty, fmtDate, Mockup, Stat } from "@/components/ui";
import { TECHNIQUES } from "@/lib/catalog";
import { listOrders } from "@/lib/orders";
import { listPartners } from "@/lib/partners";
import { soles } from "@/lib/pricing";
import { ORDER_STATUS, type OrderStatus } from "@/lib/types";
import { seedAction } from "./actions";

const FILTERS: { id: string; label: string; match: OrderStatus[] }[] = [
  { id: "todo", label: "Todos", match: [] },
  { id: "nuevos", label: "Por confirmar", match: ["por_pagar", "cotizacion"] },
  { id: "asignar", label: "Por asignar", match: ["confirmado"] },
  { id: "taller", label: "En taller", match: ["asignado", "en_produccion"] },
  { id: "qc", label: "Control de calidad", match: ["control_calidad"] },
  { id: "salida", label: "Por entregar", match: ["listo", "enviado"] },
  { id: "cerrados", label: "Cerrados", match: ["entregado", "cancelado"] },
];

export default async function AdminOrders({ searchParams }: PageProps<"/admin">) {
  const { f = "todo" } = await searchParams;
  const [orders, partners] = await Promise.all([listOrders(), listPartners()]);
  const filter = FILTERS.find((x) => x.id === f) ?? FILTERS[0];
  const shown = filter.match.length ? orders.filter((o) => filter.match.includes(o.status)) : orders;
  const paid = orders.filter((o) => o.payment.status === "pagado" && o.status !== "cancelado");
  const byId = new Map(partners.map((p) => [p.id, p]));

  if (!orders.length && !partners.length) {
    return (
      <div className="mx-auto max-w-[520px] py-16 text-center">
        <h1 className="text-[28px] font-display tracking-tight">Todavía no hay pedidos ni partners</h1>
        <p className="mt-2 text-[15px] text-mute">Crea un pedido desde el estudio o carga datos de demostración para mostrarle el portal a un taller.</p>
        <div className="mt-6 flex justify-center gap-2">
          <Link href="/studio" className={btn.ghost}>
            Abrir el estudio
          </Link>
          <form action={seedAction}>
            <button className={btn.dark}>Cargar demo</button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <>
      {!partners.length && (
        <form action={seedAction} className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-dashed border-line px-4 py-3 text-[14px]">
          <span className="text-mute">Aún no hay partners. Carga talleres y pedidos de demostración para probar el portal (TAL-DEMO / DEMO-2026).</span>
          <button className={btn.small}>Cargar demo</button>
        </form>
      )}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Stat label="Ventas confirmadas" value={soles(paid.reduce((n, o) => n + o.quote.subtotal, 0))} sub={`${paid.length} pedidos`} />
        <Stat label="Margen" value={soles(paid.reduce((n, o) => n + o.quote.margin, 0))} sub="ventas menos pago a talleres" />
        <Stat label="Polos" value={paid.reduce((n, o) => n + o.quote.qty, 0)} sub="confirmados" />
        <Stat label="Por asignar" value={orders.filter((o) => o.status === "confirmado").length} sub="pedidos sin taller" />
        <Stat
          label="Partners"
          value={partners.filter((p) => p.status === "certificado").length}
          sub={`${partners.filter((p) => ["postulado", "en_revision", "muestra"].includes(p.status)).length} postulaciones abiertas`}
        />
      </div>

      <div className="mt-8 flex flex-wrap gap-1.5">
        {FILTERS.map((x) => {
          const n = x.match.length ? orders.filter((o) => x.match.includes(o.status)).length : orders.length;
          return (
            <Link
              key={x.id}
              href={x.id === "todo" ? "/admin" : `/admin?f=${x.id}`}
              className={`h-8 rounded-md border px-3 text-[13px] leading-8 ${filter.id === x.id ? "border-ink bg-ink text-paper" : "border-line bg-paper hover:border-ink/40"}`}
            >
              {x.label} <span className="font-mono opacity-60">{n}</span>
            </Link>
          );
        })}
      </div>

      <div className="mt-4 grid gap-2">
        {shown.length ? (
          shown.map((o) => {
            const s = ORDER_STATUS[o.status];
            const p = o.partnerId ? byId.get(o.partnerId) : undefined;
            return (
              <Link
                key={o.code}
                href={`/admin/pedidos/${o.code}`}
                className="grid grid-cols-[56px_1fr_auto] items-center gap-4 rounded-2xl border border-line bg-paper p-3 transition hover:border-ink/30 md:grid-cols-[56px_1.2fr_1fr_1fr_auto]"
              >
                <Mockup src={o.mockups.front} color={o.design.color} alt="" className="aspect-[4/5] w-14 rounded-lg" />
                <div className="min-w-0">
                  <p className="font-mono text-[13.5px] font-semibold">{o.code}</p>
                  <p className="truncate text-[13.5px] text-mute">
                    {o.customer.name} · {fmtDate(o.createdAt)}
                  </p>
                </div>
                <p className="hidden text-[13.5px] md:block">
                  {o.quote.qty} × {TECHNIQUES[o.design.technique].name}
                  <span className="block text-mute">{p ? p.business : "Sin taller"}</span>
                </p>
                <p className="hidden text-[13.5px] md:block">
                  <span className="font-semibold">{soles(o.quote.total)}</span>
                  <span className="block text-good">+{soles(o.quote.margin)}</span>
                </p>
                <Chip tone={s.tone}>{s.label}</Chip>
              </Link>
            );
          })
        ) : (
          <Empty>No hay pedidos en esta vista.</Empty>
        )}
      </div>
    </>
  );
}
