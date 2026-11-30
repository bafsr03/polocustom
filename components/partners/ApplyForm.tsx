"use client";

import { useActionState, useState } from "react";
import { apply } from "@/app/talleres/actions";
import { btn, field } from "@/components/ui";
import { TECHNIQUES, type TechniqueId } from "@/lib/catalog";
import type { ApplyState } from "@/lib/partners";
import { GARMENTS, PARTNER_KIND, type PartnerKind } from "@/lib/types";

export default function ApplyForm() {
  const [state, action, pending] = useActionState<ApplyState, FormData>(apply, {});
  const v = state.values ?? {};
  const e = state.errors ?? {};
  const [kind, setKind] = useState<PartnerKind | "">((v.kind as PartnerKind) || "");
  const producer = kind && PARTNER_KIND[kind].producer;

  if (state.ok) {
    return (
      <div className="rounded-3xl border border-line bg-paper p-8">
        <p className="label">Postulación recibida</p>
        <h3 className="mt-2 text-[28px] font-display tracking-tight">Gracias, {state.ok.business}.</h3>
        <p className="mt-3 text-[16px] text-ink/75">
          Tu código es <b className="font-mono">{state.ok.code}</b>. Te escribiremos por WhatsApp en los próximos días para coordinar una visita a tu taller y una muestra de prueba.
        </p>
      </div>
    );
  }

  return (
    <form action={action} className="space-y-8 rounded-3xl border border-line bg-paper p-5 md:p-8" noValidate>
      <fieldset>
        <legend className="mb-4 font-display text-[19px]">¿Qué tipo de partner eres?</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {(Object.keys(PARTNER_KIND) as PartnerKind[]).map((k) => (
            <label key={k} className={`cursor-pointer rounded-2xl border px-4 py-3 transition ${kind === k ? "border-ink bg-bone/60" : "border-line hover:border-ink/40"}`}>
              <input type="radio" name="kind" value={k} checked={kind === k} onChange={() => setKind(k)} className="sr-only" />
              <span className="block text-[15px] font-semibold">{PARTNER_KIND[k].name}</span>
              <span className="block text-[13px] leading-snug text-mute">{PARTNER_KIND[k].blurb}</span>
            </label>
          ))}
        </div>
        <Err msg={e.kind} />
      </fieldset>

      <fieldset className="grid gap-4 sm:grid-cols-2">
        <legend className="mb-4 font-display text-[19px]">Tu negocio</legend>
        <F label="Nombre del taller o negocio" name="business" v={v.business} err={e.business} />
        <F label="Persona de contacto" name="contact" v={v.contact} err={e.contact} autoComplete="name" />
        <F label="WhatsApp" name="phone" v={v.phone} err={e.phone} inputMode="tel" autoComplete="tel" placeholder="987 654 321" />
        <F label="Correo (opcional)" name="email" v={v.email} err={e.email} type="email" autoComplete="email" />
        <F label="RUC (opcional)" name="ruc" v={v.ruc} err={e.ruc} inputMode="numeric" />
        <F label="Distrito" name="district" v={v.district} err={e.district} placeholder="La Victoria" />
        <div className="sm:col-span-2">
          <F label="Dirección, galería y stand (opcional)" name="address" v={v.address} placeholder="Jr. Gamarra 1000, Galería ..., stand ..." />
        </div>
      </fieldset>

      {kind && (
        <fieldset className="space-y-4">
          <legend className="mb-4 font-display text-[19px]">Tu capacidad</legend>
          {producer && (
            <div>
              <p className="mb-2 text-[13px] font-medium">Técnicas que manejas</p>
              <div className="flex flex-wrap gap-2">
                {(Object.keys(TECHNIQUES) as TechniqueId[]).map((t) => (
                  <Check key={t} name="techniques" value={t} label={TECHNIQUES[t].name} />
                ))}
              </div>
              <Err msg={e.techniques} />
            </div>
          )}
          {(kind === "taller" || kind === "operario") && (
            <div>
              <p className="mb-2 text-[13px] font-medium">Prendas que produces</p>
              <div className="flex flex-wrap gap-2">
                {GARMENTS.map((g) => (
                  <Check key={g} name="garments" value={g} label={g} />
                ))}
              </div>
            </div>
          )}
          <div className="grid gap-4 sm:grid-cols-3">
            <F label={kind === "logistica" ? "Entregas por semana" : "Prendas por semana"} name="capacityWeek" v={v.capacityWeek} err={e.capacityWeek} inputMode="numeric" placeholder="200" />
            <F label="Pedido mínimo" name="minOrder" v={v.minOrder} inputMode="numeric" placeholder="1" />
            <F label="Años de experiencia" name="years" v={v.years} inputMode="numeric" />
          </div>
          <label className="block">
            <span className="mb-1 block text-[13px] font-medium">{kind === "logistica" ? "Vehículos y zonas que cubres" : "Máquinas y equipos"}</span>
            <textarea name="machines" defaultValue={v.machines} rows={3} className={`${field} h-auto py-2`} placeholder={kind === "logistica" ? "Moto propia, Lima centro y sur" : "2 remalladoras, 1 recubridora, plancha DTF 40×50, impresora DTF 60 cm"} />
          </label>
          <F label="Instagram, catálogo o fotos de tu trabajo (opcional)" name="portfolio" v={v.portfolio} placeholder="instagram.com/mitaller" />
          <F label="¿Cómo prefieres cobrar? (opcional)" name="payout" v={v.payout} placeholder="Yape, Plin o cuenta BCP/Interbank" />
          <label className="block">
            <span className="mb-1 block text-[13px] font-medium">Cuéntanos de tu taller (opcional)</span>
            <textarea name="about" defaultValue={v.about} rows={3} className={`${field} h-auto py-2`} />
          </label>
        </fieldset>
      )}

      <div>
        <label className="flex items-start gap-3 text-[14px]">
          <input type="checkbox" name="terms" className="mt-1 size-4 accent-[var(--accent)]" />
          <span>Autorizo a PoloCustom a contactarme por WhatsApp y a visitar mi taller como parte de la certificación.</span>
        </label>
        <Err msg={e.terms} />
      </div>

      {state.error && <p className="rounded-xl bg-bad/10 px-4 py-3 text-[14px] text-bad">{state.error}</p>}
      <button disabled={pending} className={`${btn.primary} h-12 w-full sm:w-auto sm:px-8`}>
        {pending ? "Enviando…" : "Enviar postulación"}
      </button>
    </form>
  );
}

function F({ label, name, v, err, ...rest }: { label: string; name: string; v?: string; err?: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className="block">
      <span className="mb-1 block text-[13px] font-medium">{label}</span>
      <input name={name} defaultValue={v} className={field} {...rest} />
      <Err msg={err} />
    </label>
  );
}

function Check({ name, value, label }: { name: string; value: string; label: string }) {
  return (
    <label className="cursor-pointer">
      <input type="checkbox" name={name} value={value} className="peer sr-only" />
      <span className="inline-flex h-9 items-center rounded-md border border-line px-3.5 text-[13.5px] transition peer-checked:border-ink peer-checked:bg-ink peer-checked:text-paper peer-focus-visible:ring-2 peer-focus-visible:ring-accent">
        {label}
      </span>
    </label>
  );
}

const Err = ({ msg }: { msg?: string }) => (msg ? <span className="mt-1 block text-[12.5px] text-bad">{msg}</span> : null);
