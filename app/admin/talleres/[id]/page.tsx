import { notFound } from "next/navigation";
import { BackLink, btn, Chip, fmtDate, WhatsAppLink } from "@/components/ui";
import { TECHNIQUES } from "@/lib/catalog";
import { listOrders } from "@/lib/orders";
import { getPartner } from "@/lib/partners";
import { soles } from "@/lib/pricing";
import { ORDER_STATUS, PARTNER_KIND, PARTNER_STATUS, type PartnerStatus } from "@/lib/types";
import { partnerStatusAction, partnerUpdateAction } from "../../actions";
import Certify from "./Certify";

const MOVES: Partial<Record<PartnerStatus, { to: PartnerStatus; label: string }[]>> = {
  postulado: [{ to: "en_revision", label: "Agendar visita" }, { to: "rechazado", label: "No aprobar" }],
  en_revision: [{ to: "muestra", label: "Pedir muestra de prueba" }, { to: "rechazado", label: "No aprobar" }],
  muestra: [{ to: "rechazado", label: "Muestra no aprobada" }],
  certificado: [{ to: "pausado", label: "Pausar partner" }],
  pausado: [{ to: "certificado", label: "Reactivar" }],
  rechazado: [{ to: "en_revision", label: "Reabrir" }],
};

export default async function AdminPartner({ params }: PageProps<"/admin/talleres/[id]">) {
  const { id } = await params;
  const p = await getPartner(id);
  if (!p) notFound();
  const jobs = (await listOrders()).filter((o) => o.partnerId === p.id);
  const st = PARTNER_STATUS[p.status];
  const earned = jobs.filter((o) => o.partnerPaidAt).reduce((n, o) => n + o.quote.payout, 0);

  return (
    <div className="space-y-8">
      <div>
        <BackLink href="/admin/talleres">Talleres y partners</BackLink>
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <h1 className="text-[30px] font-display tracking-tight">{p.business}</h1>
          <span className="font-mono text-[14px] text-mute">{p.code}</span>
          <Chip tone={st.tone}>{st.label}</Chip>
        </div>
        <p className="text-[14px] text-mute">
          {PARTNER_KIND[p.kind].name} · postuló el {fmtDate(p.createdAt)}
        </p>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.2fr_1fr]">
        <section className="rounded-2xl border border-line bg-paper p-5">
          <dl className="grid gap-x-6 gap-y-3 text-[14px] sm:grid-cols-2">
            <Item k="Contacto" v={p.contact} />
            <Item k="WhatsApp" v={p.phone} mono />
            <Item k="Correo" v={p.email} mono />
            <Item k="RUC" v={p.ruc} mono />
            <Item k="Ubicación" v={[p.district, p.address].filter(Boolean).join(", ")} />
            <Item k="Experiencia" v={p.years ? `${p.years} años` : undefined} />
            <Item k="Técnicas" v={p.techniques.map((t) => TECHNIQUES[t].name).join(", ")} />
            <Item k="Prendas" v={p.garments.join(", ")} />
            <Item k="Capacidad" v={`${p.capacityWeek} por semana · mínimo ${p.minOrder}`} />
            <Item k="Cobro" v={p.payout} />
            <Item k="Portafolio" v={p.portfolio} />
          </dl>
          {p.machines && <Block k="Máquinas y equipos" v={p.machines} />}
          {p.about && <Block k="Sobre el taller" v={p.about} />}
          <WhatsAppLink phone={p.phone} text={`Hola ${p.contact.split(" ")[0]}, te escribimos de PoloCustom por tu postulación ${p.code}.`} className={`${btn.small} mt-5`}>
            WhatsApp
          </WhatsAppLink>
        </section>

        <div className="space-y-4">
          <section className="rounded-2xl border border-line bg-paper p-5">
            <h2 className="label mb-3">Certificación</h2>
            <ol className="mb-4 flex gap-1">
              {(["postulado", "en_revision", "muestra", "certificado"] as PartnerStatus[]).map((s, i, all) => (
                <li key={s} className="flex-1">
                  <div className={`h-1.5 rounded-full ${all.indexOf(p.status) >= i || p.status === "pausado" ? "bg-accent" : "bg-ink/10"}`} />
                  <p className="mt-1.5 text-[11px] text-mute">{PARTNER_STATUS[s].label}</p>
                </li>
              ))}
            </ol>
            {(p.status === "en_revision" || p.status === "muestra" || p.status === "postulado") && (
              <Certify id={p.id} code={p.code} phone={p.phone} contact={p.contact} rekey={false} />
            )}
            <div className="mt-3 flex flex-wrap gap-2">
              {(MOVES[p.status] ?? []).map((m) => (
                <form key={m.to} action={partnerStatusAction}>
                  <input type="hidden" name="id" value={p.id} />
                  <input type="hidden" name="status" value={m.to} />
                  <button className={m.to === "rechazado" ? `${btn.small} text-bad` : btn.small}>{m.label}</button>
                </form>
              ))}
            </div>
            {p.status === "certificado" && (
              <div className="mt-4 border-t border-line pt-4">
                <p className="mb-2 text-[13px] text-mute">¿Perdió su clave? Genera una nueva; la anterior deja de funcionar.</p>
                <Certify id={p.id} code={p.code} phone={p.phone} contact={p.contact} rekey />
              </div>
            )}
          </section>

          <form action={partnerUpdateAction} className="space-y-3 rounded-2xl border border-line bg-paper p-5">
            <input type="hidden" name="id" value={p.id} />
            <h2 className="label">Ajustes</h2>
            <div className="grid grid-cols-3 gap-2">
              <Num label="Capacidad/sem." name="capacityWeek" value={p.capacityWeek} />
              <Num label="Mínimo" name="minOrder" value={p.minOrder} />
              <Num label="Calificación 1–5" name="rating" value={p.rating ?? ""} step="0.1" />
            </div>
            <textarea name="notes" defaultValue={p.notes} rows={3} placeholder="Notas internas: visita, muestra, tiempos…" className="w-full rounded-xl border border-line p-3 text-[14px] outline-none focus:border-ink" />
            <button className={btn.small}>Guardar</button>
          </form>
        </div>
      </div>

      <section>
        <h2 className="label mb-2">
          Trabajos · {jobs.length} · cobrado {soles(earned)}
        </h2>
        <div className="divide-y divide-line rounded-2xl border border-line bg-paper">
          {jobs.length ? (
            jobs.map((o) => (
              <a key={o.code} href={`/admin/pedidos/${o.code}`} className="flex items-center justify-between gap-3 px-4 py-2.5 text-[14px] hover:bg-bone/40">
                <span className="font-mono">{o.code}</span>
                <span className="text-mute">{o.quote.qty} polos</span>
                <span className="font-mono">{soles(o.quote.payout)}</span>
                <Chip tone={ORDER_STATUS[o.status].tone}>{ORDER_STATUS[o.status].label}</Chip>
              </a>
            ))
          ) : (
            <p className="px-4 py-6 text-center text-[14px] text-mute">Sin trabajos todavía.</p>
          )}
        </div>
      </section>

      <section>
        <h2 className="label mb-2">Historial</h2>
        <ol className="space-y-1.5 text-[13.5px]">
          {p.history.map((h, i) => (
            <li key={i}>
              <span className="font-mono text-mute">{fmtDate(h.at, true)}</span> · <b>{PARTNER_STATUS[h.status].label}</b>
              {h.note ? <span className="text-mute"> · {h.note}</span> : null}
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}

function Item({ k, v, mono }: { k: string; v?: string; mono?: boolean }) {
  return (
    <div>
      <dt className="label">{k}</dt>
      <dd className={mono ? "font-mono text-[13.5px]" : ""}>{v || "—"}</dd>
    </div>
  );
}

function Block({ k, v }: { k: string; v: string }) {
  return (
    <div className="mt-4">
      <p className="label">{k}</p>
      <p className="mt-1 whitespace-pre-line text-[14px]">{v}</p>
    </div>
  );
}

function Num({ label, name, value, step }: { label: string; name: string; value: number | string; step?: string }) {
  return (
    <label className="block">
      <span className="mb-1 block text-[12px] text-mute">{label}</span>
      <input name={name} type="number" step={step} defaultValue={value} className="h-10 w-full rounded-xl border border-line px-2.5 font-mono text-[14px] outline-none focus:border-ink" />
    </label>
  );
}
