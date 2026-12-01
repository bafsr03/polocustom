import type { Metadata } from "next";
import { WhatsAppLink } from "@/components/ui";
import { ByCode, ByContact, RecentOrders } from "@/components/orders/TrackForms";
import { normalizeOrderCode } from "@/lib/tracking";

export const metadata: Metadata = {
  title: "Sigue tu pedido",
  description: "Consulta el estado de tu pedido de PoloCustom con tu código o tu WhatsApp.",
};

export default async function TrackPage({ searchParams }: PageProps<"/seguimiento">) {
  const { codigo } = await searchParams;
  const asked = typeof codigo === "string" ? codigo : undefined;
  // Arriving from a broken or mistyped order link: prefill it and say what happened.
  const notFound = asked ? `No encontramos el pedido ${normalizeOrderCode(asked) ?? asked}. Revisa el código o búscalo con tu WhatsApp.` : undefined;
  const wa = process.env.NEXT_PUBLIC_WHATSAPP;

  return (
    <main className="mx-auto max-w-[640px] px-5 pb-24 pt-12 md:pt-20">
      <p className="label">Seguimiento</p>
      <h1 className="display mt-3 text-[clamp(38px,7vw,64px)] leading-[1.02]">Sigue tu pedido</h1>
      <p className="mt-4 text-[16px] text-ink/75">Mira en qué paso está tu polo, cuándo estará listo y cómo va el pago. No necesitas cuenta.</p>

      <div className="mt-10 space-y-6">
        <RecentOrders />

        <section className="rounded-2xl border border-line bg-paper p-5 md:p-6">
          <ByCode initialCode={asked} initialError={notFound} />
        </section>

        <details className="group rounded-2xl border border-line bg-paper p-5 md:p-6" open={!!notFound}>
          <summary className="flex cursor-pointer list-none items-center justify-between text-[15px] font-semibold">
            ¿No tienes el código?
            <span className="text-mute transition-transform group-open:rotate-45" aria-hidden>
              +
            </span>
          </summary>
          <p className="mb-4 mt-2 text-[13.5px] text-mute">Búscalo con el WhatsApp y el nombre que pusiste al hacer el pedido.</p>
          <ByContact />
        </details>

        {wa && (
          <p className="text-center text-[13.5px] text-mute">
            ¿Algo no cuadra?{" "}
            <WhatsAppLink phone={wa} text="Hola, quiero consultar por mi pedido" className="link-draw text-ink">
              Escríbenos por WhatsApp
            </WhatsAppLink>
          </p>
        )}
      </div>
    </main>
  );
}
