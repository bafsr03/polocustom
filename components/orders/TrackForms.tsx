"use client";

import Link from "next/link";
import { useActionState } from "react";
import { trackByCode, trackByContact, type TrackState } from "@/app/seguimiento/actions";
import { field, fmtDate } from "@/components/ui";
import { useRecentOrders } from "./recent";

export function ByCode({ initialCode, initialError }: { initialCode?: string; initialError?: string }) {
  const [state, action, pending] = useActionState<TrackState, FormData>(trackByCode, { error: initialError, values: { code: initialCode } });
  return (
    <form action={action} className="space-y-3">
      <label className="block">
        <span className="mb-1 block text-[13px] font-medium">Código de pedido</span>
        <input
          name="code"
          defaultValue={state.values?.code}
          placeholder="PC-XXXXXX"
          autoCapitalize="characters"
          autoComplete="off"
          spellCheck={false}
          className={`${field} h-12 font-mono text-[17px] uppercase tracking-[0.08em]`}
        />
      </label>
      {state.error && <p className="rounded-lg bg-bad/10 px-3 py-2 text-[13.5px] text-bad">{state.error}</p>}
      <button disabled={pending} className="btn btn-primary btn-arrow h-12 w-full">
        {pending ? "Buscando…" : "Ver mi pedido"}
      </button>
      <p className="text-[12.5px] text-mute">Está en el correo de confirmación y en el enlace de tu pedido. También puedes pegar el enlace completo.</p>
    </form>
  );
}

export function ByContact() {
  const [state, action, pending] = useActionState<TrackState, FormData>(trackByContact, {});
  return (
    <form action={action} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1 block text-[13px] font-medium">WhatsApp del pedido</span>
          <input name="phone" defaultValue={state.values?.phone} inputMode="tel" autoComplete="tel" placeholder="987 654 321" className={field} />
        </label>
        <label className="block">
          <span className="mb-1 block text-[13px] font-medium">Tu primer nombre</span>
          <input name="name" defaultValue={state.values?.name} autoComplete="given-name" placeholder="Como en el pedido" className={field} />
        </label>
      </div>
      {state.error && <p className="rounded-lg bg-bad/10 px-3 py-2 text-[13.5px] text-bad">{state.error}</p>}
      {state.found && (
        <ul className="divide-y divide-line rounded-xl border border-line bg-paper">
          {state.found.map((o) => (
            <li key={o.code}>
              <Link href={`/pedido/${o.code}`} className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-ink/[0.03]">
                <span>
                  <span className="block font-mono text-[14px] font-semibold">{o.code}</span>
                  <span className="block text-[12.5px] text-mute">{fmtDate(o.createdAt)}</span>
                </span>
                <span className="text-[13px] text-mute">{o.status} →</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      <button disabled={pending} className="btn btn-ghost h-11 w-full">
        {pending ? "Buscando…" : "Buscar mis pedidos"}
      </button>
    </form>
  );
}

export function RecentOrders() {
  const recent = useRecentOrders();
  if (!recent.length) return null;
  return (
    <section className="rounded-2xl border border-line bg-paper p-5">
      <p className="label mb-3">Pedidos abiertos en este dispositivo</p>
      <ul className="space-y-2">
        {recent.map((o) => (
          <li key={o.code}>
            <Link href={`/pedido/${o.code}`} className="btn btn-dark btn-arrow h-11 w-full justify-between px-4 font-mono">
              {o.code}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
