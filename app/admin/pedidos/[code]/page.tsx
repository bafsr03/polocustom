import { notFound } from "next/navigation";
import TechSheet from "@/components/TechSheet";
import { BackLink, btn, Chip, fmtDate, WhatsAppLink } from "@/components/ui";
import { SHIPPING } from "@/lib/catalog";
import { canMove, listOrders, suggestPartners, getOrder } from "@/lib/orders";
import { listPartners } from "@/lib/partners";
import { soles } from "@/lib/pricing";
import { ORDER_STATUS, type OrderStatus } from "@/lib/types";
import { assignAction, moveOrderAction, noteAction, partnerPaidAction } from "../../actions";

const NEXT_LABEL: Partial<Record<OrderStatus, string>> = {
  confirmado: "Confirmar pago",
  en_produccion: "Marcar en producción",
  control_calidad: "Recibido del taller",
  listo: "Aprobar calidad",
  enviado: "Marcar enviado",
  entregado: "Marcar entregado",
};

export default async function AdminOrder({ params }: PageProps<"/admin/pedidos/[code]">) {
  const { code } = await params;
  const o = await getOrder(code);
  if (!o) notFound();
  const [partners, orders] = await Promise.all([listPartners(), listOrders()]);
  const partner = partners.find((p) => p.id === o.partnerId);
  const s = ORDER_STATUS[o.status];
  // Production is the workshop's to start, and taking a job back has its own button below.
  const moves = (Object.keys(NEXT_LABEL) as OrderStatus[]).filter(
    (to) => canMove("admin", o.status, to) && to !== "en_produccion" && !(to === "confirmado" && o.status === "asignado"),
  );
  const suggestions = o.status === "confirmado" ? suggestPartners(o, partners, orders) : [];
  const c = o.customer;

  return (
    <div className="space-y-8">
      <div>
        <BackLink href="/admin">Pedidos</BackLink>
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <h1 className="font-mono text-[30px] font-bold tracking-tight">{o.code}</h1>
          <Chip tone={s.tone}>{s.label}</Chip>
          <span className="text-[13px] text-mute">{fmtDate(o.createdAt, true)}</span>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <section className="rounded-2xl border border-line bg-paper p-5">
          <h2 className="label mb-3">Cliente</h2>
          <p className="text-[16px] font-semibold">{c.name}</p>
          {c.company && <p className="text-[14px] text-mute">{c.company}</p>}
          <p className="mt-2 font-mono text-[13.5px]">{c.phone}</p>
          {c.email && <p className="font-mono text-[13.5px]">{c.email}</p>}
          <p className="mt-2 text-[14px]">
            {SHIPPING[o.ship].name} · {c.district}
            {c.address ? `, ${c.address}` : ""}
          </p>
          {c.neededBy && <p className="text-[14px]">Lo necesita para: {fmtDate(c.neededBy)}</p>}
          {c.notes && <p className="mt-2 rounded-lg bg-bone/60 p-2.5 text-[13.5px]">{c.notes}</p>}
          <WhatsAppLink phone={c.phone} text={`Hola ${c.name.split(" ")[0]}, te escribimos de PoloCustom por tu pedido ${o.code}.`} className={`${btn.small} mt-4`}>
            WhatsApp al cliente
          </WhatsAppLink>
        </section>

        <section className="rounded-2xl border border-line bg-paper p-5">
          <h2 className="label mb-3">Números</h2>
          <dl className="space-y-1 text-[14px]">
            {o.quote.lines.map((l) => (
              <Row key={l.label} k={l.label} v={soles(l.amount)} />
            ))}
            <Row k={`${o.quote.qty} × ${soles(o.quote.unit)}${o.quote.setup ? ` + ${soles(o.quote.setup)}` : ""}${o.quote.discountPct ? ` (-${o.quote.discountPct}%)` : ""}`} v={soles(o.quote.subtotal)} />
            <Row k="Envío" v={soles(o.quote.shipping)} />
            <Row k="Cobrado al cliente" v={soles(o.quote.total)} strong />
            <Row k="Pago al taller" v={`- ${soles(o.quote.payout)}`} />
            <Row k="Margen" v={soles(o.quote.margin)} strong good />
          </dl>
          <p className="mt-3 text-[13px] text-mute">
            Pago: {o.payment.method === "mercadopago" ? "Mercado Pago" : "Coordinar"} · {o.payment.status}
            {o.payment.mpPaymentId ? ` · #${o.payment.mpPaymentId}` : ""}
          </p>
        </section>

        <section className="rounded-2xl border border-line bg-paper p-5">
          <h2 className="label mb-3">Siguiente paso</h2>
          {o.status === "confirmado" && <p className="mb-2 text-[14px] text-mute">Asígnalo a un taller certificado (abajo).</p>}
          {o.status === "asignado" && <p className="mb-2 text-[14px] text-mute">Esperando que el taller acepte desde su portal.</p>}
          {o.status === "en_produccion" && <p className="mb-2 text-[14px] text-mute">En el taller. Lo marcará como terminado al entregarlo.</p>}
          <div className="flex flex-wrap gap-2">
            {moves.map((to) => (
              <form key={to} action={moveOrderAction}>
                <input type="hidden" name="code" value={o.code} />
                <input type="hidden" name="to" value={to} />
                <button className={to === "listo" || to === "confirmado" ? btn.primary : btn.ghost}>{NEXT_LABEL[to]}</button>
              </form>
            ))}
            {o.status === "control_calidad" && (
              <form action={moveOrderAction}>
                <input type="hidden" name="code" value={o.code} />
                <input type="hidden" name="to" value="en_produccion" />
                <input type="hidden" name="note" value="Devuelto al taller por control de calidad" />
                <button className={btn.ghost}>Devolver al taller</button>
              </form>
            )}
            {o.status === "asignado" && (
              <form action={moveOrderAction}>
                <input type="hidden" name="code" value={o.code} />
                <input type="hidden" name="to" value="confirmado" />
                <input type="hidden" name="note" value="Reasignación" />
                <button className={btn.ghost}>Quitar al taller</button>
              </form>
            )}
          </div>
          {partner && (
            <div className="mt-4 border-t border-line pt-3 text-[14px]">
              <p>
                Taller: <b>{partner.business}</b> <span className="font-mono text-[12px] text-mute">{partner.code}</span>
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                <WhatsAppLink phone={partner.phone} text={`Hola ${partner.contact.split(" ")[0]}, te escribimos por el trabajo ${o.code} de PoloCustom.`} className={btn.small}>
                  WhatsApp al taller
                </WhatsAppLink>
                {["control_calidad", "listo", "enviado", "entregado"].includes(o.status) &&
                  (o.partnerPaidAt ? (
                    <Chip tone="good">Pagado al taller {fmtDate(o.partnerPaidAt)}</Chip>
                  ) : (
                    <form action={partnerPaidAction}>
                      <input type="hidden" name="code" value={o.code} />
                      <button className={btn.small}>Registrar pago al taller</button>
                    </form>
                  ))}
              </div>
            </div>
          )}
          {o.status !== "cancelado" && o.status !== "entregado" && (
            <form action={moveOrderAction} className="mt-4 border-t border-line pt-3">
              <input type="hidden" name="code" value={o.code} />
              <input type="hidden" name="to" value="cancelado" />
              <button className="text-[13px] text-bad hover:underline">Cancelar pedido</button>
            </form>
          )}
        </section>
      </div>

      {o.status === "confirmado" && (
        <section>
          <h2 className="text-[20px] font-display tracking-tight">Asignar a un taller</h2>
          <p className="text-[13.5px] text-mute">Talleres certificados con {o.design.technique.toUpperCase()}, ordenados por espacio libre esta semana.</p>
          <div className="mt-3 grid gap-2 md:grid-cols-2">
            {suggestions.length ? (
              suggestions.map(({ partner: p, load, free, fits }) => (
                <form key={p.id} action={assignAction} className={`flex items-center justify-between gap-3 rounded-2xl border bg-paper p-4 ${fits ? "border-line" : "border-dashed border-line opacity-70"}`}>
                  <input type="hidden" name="code" value={o.code} />
                  <input type="hidden" name="partner" value={p.id} />
                  <div>
                    <p className="font-semibold">
                      {p.business} <span className="font-mono text-[12px] text-mute">{p.code}</span>
                    </p>
                    <p className="text-[13px] text-mute">
                      {p.district} · carga {load}/{p.capacityWeek} · libre {free} · mín. {p.minOrder}
                      {p.rating ? ` · ★ ${p.rating.toFixed(1)}` : ""}
                    </p>
                  </div>
                  <button className={fits ? btn.primary : btn.ghost}>Asignar</button>
                </form>
              ))
            ) : (
              <p className="rounded-2xl border border-dashed border-line p-4 text-[14px] text-mute">Ningún taller certificado y activo hace {o.design.technique}. Certifica uno en Talleres y partners.</p>
            )}
          </div>
        </section>
      )}

      <section>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-[20px] font-display tracking-tight">Ficha técnica</h2>
          <a href={`/admin/pedidos/${o.code}/archivos`} download className="no-print inline-flex h-9 items-center rounded-md border border-line px-3.5 text-[13px] font-semibold hover:border-ink/40">
            Descargar ficha y archivos (.zip)
          </a>
        </div>
        <TechSheet o={o} files={`/admin/pedidos/${o.code}/archivos`} />
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        <section>
          <h2 className="label mb-2">Historial</h2>
          <ol className="space-y-2 rounded-2xl border border-line bg-paper p-4 text-[13.5px]">
            {o.timeline.map((t, i) => (
              <li key={i} className="flex flex-wrap gap-x-3">
                <span className="font-mono text-mute">{fmtDate(t.at, true)}</span>
                <span className="font-semibold">{ORDER_STATUS[t.status].label}</span>
                <span className="text-mute">
                  {t.by}
                  {t.note ? ` · ${t.note}` : ""}
                </span>
              </li>
            ))}
          </ol>
        </section>
        <form action={noteAction}>
          <input type="hidden" name="code" value={o.code} />
          <label className="label mb-2 block" htmlFor="notes">
            Notas internas
          </label>
          <textarea id="notes" name="notes" defaultValue={o.notes} rows={5} className="w-full rounded-2xl border border-line bg-paper p-3 text-[14px] outline-none focus:border-ink" />
          <button className={`${btn.small} mt-2`}>Guardar nota</button>
        </form>
      </div>
    </div>
  );
}

function Row({ k, v, strong, good }: { k: string; v: string; strong?: boolean; good?: boolean }) {
  return (
    <div className={`flex justify-between gap-3 ${strong ? "border-t border-line pt-1 font-bold" : ""} ${good ? "text-good" : ""}`}>
      <dt className={strong ? "" : "text-mute"}>{k}</dt>
      <dd className="font-mono">{v}</dd>
    </div>
  );
}
