import Link from "next/link";
import { Chip, Empty, fmtDate } from "@/components/ui";
import { TECHNIQUES } from "@/lib/catalog";
import { listOrders } from "@/lib/orders";
import { listPartners } from "@/lib/partners";
import { PARTNER_KIND, PARTNER_STATUS, type Partner, type PartnerStatus } from "@/lib/types";

const GROUPS: { title: string; match: PartnerStatus[] }[] = [
  { title: "Postulaciones por revisar", match: ["postulado", "en_revision", "muestra"] },
  { title: "Certificados", match: ["certificado"] },
  { title: "Pausados y no aprobados", match: ["pausado", "rechazado"] },
];

export default async function AdminPartners() {
  const [partners, orders] = await Promise.all([listPartners(), listOrders()]);
  const load = (p: Partner) => orders.filter((o) => o.partnerId === p.id && ["asignado", "en_produccion"].includes(o.status)).reduce((n, o) => n + o.quote.qty, 0);

  return (
    <div className="space-y-10">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="text-[28px] font-display tracking-tight">Talleres y partners</h1>
        <Link href="/talleres#postular" target="_blank" className="text-[13.5px] text-mute hover:text-ink">
          Formulario público ↗
        </Link>
      </div>
      {GROUPS.map((g) => {
        const list = partners.filter((p) => g.match.includes(p.status));
        return (
          <section key={g.title}>
            <h2 className="label mb-3">
              {g.title} · {list.length}
            </h2>
            {list.length ? (
              <div className="grid gap-2">
                {list.map((p) => {
                  const st = PARTNER_STATUS[p.status];
                  return (
                    <Link
                      key={p.id}
                      href={`/admin/talleres/${p.id}`}
                      className="grid items-center gap-3 rounded-2xl border border-line bg-paper p-4 transition hover:border-ink/30 md:grid-cols-[1.3fr_1fr_1fr_auto]"
                    >
                      <div>
                        <p className="font-semibold">
                          {p.business} <span className="font-mono text-[12px] text-mute">{p.code}</span>
                        </p>
                        <p className="text-[13px] text-mute">
                          {PARTNER_KIND[p.kind].name} · {p.district} · desde {fmtDate(p.createdAt)}
                        </p>
                      </div>
                      <p className="text-[13.5px]">{p.techniques.length ? p.techniques.map((t) => TECHNIQUES[t].name).join(", ") : "—"}</p>
                      <p className="text-[13.5px] text-mute">
                        {p.status === "certificado" ? `carga ${load(p)}/${p.capacityWeek}` : `${p.capacityWeek}/semana`}
                        {p.rating ? ` · ★ ${p.rating.toFixed(1)}` : ""}
                        {p.status === "certificado" && !p.accepting ? " · pausó pedidos" : ""}
                      </p>
                      <Chip tone={st.tone}>{st.label}</Chip>
                    </Link>
                  );
                })}
              </div>
            ) : (
              <Empty>Nada aquí por ahora.</Empty>
            )}
          </section>
        );
      })}
    </div>
  );
}
