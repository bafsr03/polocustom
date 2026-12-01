import type { Metadata } from "next";
import { redirect } from "next/navigation";
import PrintButton from "@/components/PrintButton";
import TechSheet from "@/components/TechSheet";
import Link from "next/link";
import { btn, Chip } from "@/components/ui";
import { getOrder } from "@/lib/orders";
import { currentPartner } from "@/lib/partners";
import { soles } from "@/lib/pricing";
import { ORDER_STATUS } from "@/lib/types";
import { jobAction } from "../../actions";

export const metadata: Metadata = { title: "Ficha técnica", robots: { index: false } };

export default async function Job({ params }: PageProps<"/portal/trabajo/[code]">) {
  const { code } = await params;
  const partner = await currentPartner();
  if (!partner) redirect("/portal");
  const o = await getOrder(code);
  // Customer details stay with PoloCustom: partners see the job, not the client.
  if (!o || o.partnerId !== partner.id) redirect("/portal");
  const s = ORDER_STATUS[o.status];
  const back = `/portal/trabajo/${o.code}`;

  return (
    <main>
      <section className="bg-ink text-paper print:bg-transparent print:text-ink">
        <div className="mx-auto max-w-[1300px] px-5 pb-10 pt-8 md:px-12 md:pb-12">
          <Link href="/portal" className="no-print link-draw text-[13px] uppercase tracking-[0.04em] text-paper/70 [font-stretch:115%] hover:text-paper">
            ← Mis trabajos
          </Link>
          <div className="mt-8 flex flex-wrap items-end justify-between gap-6">
            <div>
              <p className="label !text-paper/60 print:!text-mute">Ficha técnica · {partner.business}</p>
              <div className="mt-3 flex items-center gap-3">
                <h1 className="display text-[clamp(34px,5vw,64px)]">{o.code}</h1>
                <Chip tone={s.tone}>{s.label}</Chip>
              </div>
            </div>
            <div className="sm:text-right">
              <div className="h-px bg-accent" />
              <p className="mt-3 font-mono text-[11px] uppercase tracking-[0.08em] text-paper/70 print:text-mute">Tu pago por este trabajo</p>
              <p className="mt-2 font-display text-[clamp(32px,4vw,48px)] leading-none">{soles(o.quote.payout)}</p>
            </div>
          </div>

          <div className="no-print mt-8 flex flex-wrap gap-2">
            {o.status === "asignado" && (
              <>
                <Act code={o.code} to="en_produccion" back={back} className={btn.primary}>
                  Aceptar trabajo
                </Act>
                <Act code={o.code} to="confirmado" back="/portal" className="btn border border-paper/35 text-paper hover:border-paper">
                  Rechazar
                </Act>
              </>
            )}
            {o.status === "en_produccion" && (
              <Act code={o.code} to="control_calidad" back={back} className={btn.primary}>
                Terminé: enviar a control de calidad
              </Act>
            )}
            <a href={`/portal/trabajo/${o.code}/archivos`} download className="btn border border-paper/35 text-paper hover:border-paper">
              Descargar ficha y archivos (.zip)
            </a>
            <PrintButton className="btn border border-paper/35 text-paper hover:border-paper" />
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-[1300px] px-5 pb-24 md:px-12">
      <div className="mt-8">
        <TechSheet o={o} files={`/portal/trabajo/${o.code}/archivos`} />
      </div>
      </div>
    </main>
  );
}

function Act({ code, to, back, className, children }: { code: string; to: string; back: string; className: string; children: React.ReactNode }) {
  return (
    <form action={jobAction}>
      <input type="hidden" name="code" value={code} />
      <input type="hidden" name="to" value={to} />
      <input type="hidden" name="back" value={back} />
      <button className={className}>{children}</button>
    </form>
  );
}
