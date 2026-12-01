"use client";

// Customer details, delivery and payment. Renders the mockups, uploads the artwork, then creates the order.
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, type RefObject } from "react";
import { FITS, SHIPPING, SIDES, SIZES, TECHNIQUES, type ShipId, type SizeId } from "@/lib/catalog";
import type { Design } from "@/lib/design";
import { quote, soles } from "@/lib/pricing";
import type { Asset } from "./Studio";
import type { ViewerHandle } from "./TeeViewer";
import { uploadFile, uploadOriginal } from "./upload";

type Fields = { name: string; phone: string; email: string; company: string; district: string; address: string; neededBy: string; notes: string };

export default function Checkout(props: {
  design: Design;
  sizes: Record<SizeId, number>;
  ship: ShipId;
  setShip: (s: ShipId) => void;
  assets: Record<string, Asset>;
  viewer: RefObject<ViewerHandle | null>;
  mpEnabled: boolean;
  whatsapp?: string;
  onClose: () => void;
}) {
  const { design, sizes, ship, setShip, assets, viewer, mpEnabled, onClose } = props;
  const router = useRouter();
  const q = useMemo(() => quote(design, sizes, ship), [design, sizes, ship]);
  const [f, setF] = useState<Fields>({ name: "", phone: "", email: "", company: "", district: "", address: "", neededBy: "", notes: "" });
  const [method, setMethod] = useState<"mercadopago" | "coordinar">(mpEnabled ? "mercadopago" : "coordinar");
  const [errors, setErrors] = useState<Partial<Record<keyof Fields, string>>>({});
  const [status, setStatus] = useState<string | null>(null);
  const [failure, setFailure] = useState<string | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !status && onClose();
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [onClose, status]);

  const set = (k: keyof Fields) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setF((x) => ({ ...x, [k]: e.target.value }));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const errs: typeof errors = {};
    if (f.name.trim().length < 3) errs.name = "Escribe tu nombre.";
    if (f.phone.replace(/\D/g, "").length < 9) errs.phone = "Un WhatsApp de 9 dígitos.";
    if (f.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email)) errs.email = "Revisa el correo.";
    if (f.district.trim().length < 2) errs.district = "¿Distrito o ciudad?";
    if (ship !== "recojo" && f.address.trim().length < 5) errs.address = "¿A qué dirección enviamos?";
    setErrors(errs);
    if (Object.keys(errs).length) return;

    setFailure(null);
    try {
      setStatus("Preparando las vistas de tu polo…");
      const mockups: { front?: string; back?: string } = {};
      for (const side of SIDES) {
        if (side === "back" && !design.sides.back.length) continue;
        const blob = await viewer.current?.snapshot(side, { width: 900, height: 1125 });
        if (blob) {
          setStatus("Subiendo vistas…");
          mockups[side] = await uploadFile(blob, `mockup-${side}.png`, "mockup");
        }
      }

      setStatus("Subiendo tus archivos de diseño…");
      const uploaded: Record<string, string> = {};
      for (const side of SIDES) {
        for (const l of design.sides[side]) {
          if (l.kind !== "image" || uploaded[l.id]) continue;
          const a = assets[l.id];
          if (!a) throw new Error("Falta un archivo de diseño. Vuelve a subirlo.");
          uploaded[l.id] = await uploadOriginal(a.original, a.file);
        }
      }
      const finalDesign: Design = {
        ...design,
        sides: {
          front: design.sides.front.map((l) => (l.kind === "image" ? { ...l, src: uploaded[l.id] } : l)),
          back: design.sides.back.map((l) => (l.kind === "image" ? { ...l, src: uploaded[l.id] } : l)),
        },
      };

      setStatus(method === "mercadopago" ? "Abriendo Mercado Pago…" : "Registrando tu pedido…");
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ design: finalDesign, sizes, ship, method, customer: f, mockups }),
      });
      const data = (await res.json().catch(() => ({}))) as { code?: string; url?: string; error?: string; errors?: Record<string, string> };
      if (!res.ok || !data.code) {
        if (data.errors) setErrors(data.errors as typeof errors);
        throw new Error(data.error ?? "No pudimos registrar el pedido. Inténtalo otra vez.");
      }
      if (data.url) window.location.href = data.url;
      else router.push(`/pedido/${data.code}?nuevo=1`);
    } catch (err) {
      setFailure(err instanceof Error ? err.message : "Algo falló. Inténtalo otra vez.");
      setStatus(null);
    }
  }

  const sizesText = SIZES.filter((s) => sizes[s]).map((s) => `${sizes[s]} ${s}`).join(" · ");

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-ink/40 backdrop-blur-[2px]" onClick={() => !status && onClose()}>
      <form
        onSubmit={submit}
        onClick={(e) => e.stopPropagation()}
        className="flex h-full w-full max-w-[520px] flex-col bg-paper shadow-2xl"
        aria-label="Hacer pedido"
      >
        <header className="flex items-center justify-between border-b border-line px-5 py-4">
          <h2 className="text-[20px] font-display tracking-tight">Tu pedido</h2>
          <button type="button" onClick={onClose} disabled={!!status} className="text-[14px] text-mute hover:text-ink">
            Cerrar
          </button>
        </header>

        <div className="flex-1 space-y-6 overflow-y-auto px-5 py-5">
          <div className="rounded-2xl border border-line bg-paper p-4">
            <p className="text-[14.5px] font-semibold">
              Polo {FITS[design.fit].name} · {TECHNIQUES[design.technique].name}
            </p>
            <p className="font-mono text-[12px] text-mute">{sizesText}</p>
            <dl className="mt-3 space-y-1 text-[13.5px]">
              {q.lines.map((l) => (
                <div key={l.label} className="flex justify-between gap-3">
                  <dt className="text-mute">
                    {l.label}
                    {l.note ? <span className="text-[12px]"> · {l.note}</span> : null}
                  </dt>
                  <dd className="font-mono">{soles(l.amount)}</dd>
                </div>
              ))}
              {q.discountPct > 0 && (
                <div className="flex justify-between text-good">
                  <dt>Descuento por volumen</dt>
                  <dd className="font-mono">-{q.discountPct}%</dd>
                </div>
              )}
              <div className="flex justify-between border-t border-line pt-1.5">
                <dt className="text-mute">
                  {q.qty} × {soles(q.unit)}
                  {q.setup ? ` + ${soles(q.setup)}` : ""}
                </dt>
                <dd className="font-mono">{soles(q.subtotal)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-mute">Envío</dt>
                <dd className="font-mono">{q.shipping ? soles(q.shipping) : "Gratis"}</dd>
              </div>
              <div className="flex justify-between pt-1 text-[16px] font-bold">
                <dt>Total</dt>
                <dd>{soles(q.total)}</dd>
              </div>
            </dl>
          </div>

          <fieldset className="space-y-3">
            <legend className="label mb-2">Tus datos</legend>
            <Field label="Nombre completo" error={errors.name}>
              <input value={f.name} onChange={set("name")} autoComplete="name" className={input} />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="WhatsApp" error={errors.phone}>
                <input value={f.phone} onChange={set("phone")} inputMode="tel" autoComplete="tel" placeholder="987 654 321" className={input} />
              </Field>
              <Field label="Correo (opcional)" error={errors.email}>
                <input value={f.email} onChange={set("email")} type="email" autoComplete="email" className={input} />
              </Field>
            </div>
            <Field label="Empresa o marca (opcional)">
              <input value={f.company} onChange={set("company")} autoComplete="organization" className={input} />
            </Field>
          </fieldset>

          <fieldset className="space-y-3">
            <legend className="label mb-2">Entrega</legend>
            <div className="grid gap-2">
              {(Object.keys(SHIPPING) as ShipId[]).map((id) => (
                <label key={id} className={`flex cursor-pointer items-center justify-between rounded-xl border px-3.5 py-2.5 ${ship === id ? "border-ink bg-paper" : "border-line"}`}>
                  <span className="flex items-center gap-3">
                    <input type="radio" name="ship" checked={ship === id} onChange={() => setShip(id)} className="accent-[var(--accent)]" />
                    <span>
                      <span className="block text-[14px] font-semibold">{SHIPPING[id].name}</span>
                      <span className="block text-[12.5px] text-mute">{SHIPPING[id].blurb}</span>
                    </span>
                  </span>
                  <span className="font-mono text-[12.5px]">{SHIPPING[id].price && q.shipping ? soles(SHIPPING[id].price) : "Gratis"}</span>
                </label>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Distrito o ciudad" error={errors.district}>
                <input value={f.district} onChange={set("district")} className={input} />
              </Field>
              <Field label="¿Para cuándo? (opcional)">
                <input value={f.neededBy} onChange={set("neededBy")} type="date" className={input} />
              </Field>
            </div>
            {ship !== "recojo" && (
              <Field label="Dirección" error={errors.address}>
                <input value={f.address} onChange={set("address")} autoComplete="street-address" className={input} />
              </Field>
            )}
            <Field label="Indicaciones (opcional)">
              <textarea value={f.notes} onChange={set("notes")} rows={2} placeholder="Ej: el logo debe ir exacto a 7 cm del cuello" className={`${input} h-auto py-2`} />
            </Field>
          </fieldset>

          <fieldset>
            <legend className="label mb-2">Pago</legend>
            <div className="grid gap-2">
              {mpEnabled && (
                <PayOption checked={method === "mercadopago"} onChange={() => setMethod("mercadopago")} title="Pagar ahora con Mercado Pago" sub="Tarjeta, Yape o PagoEfectivo. Empezamos apenas se confirma." />
              )}
              <PayOption
                checked={method === "coordinar"}
                onChange={() => setMethod("coordinar")}
                title="Coordinar por WhatsApp"
                sub="Te confirmamos el pedido y pagas por Yape, Plin o transferencia. Ideal para pedidos grandes."
              />
            </div>
          </fieldset>
        </div>

        <footer className="border-t border-line px-5 py-4">
          {failure && <p className="mb-3 rounded-lg bg-bad/10 px-3 py-2 text-[13px] text-bad">{failure}</p>}
          <button disabled={!!status} className="btn btn-primary btn-arrow h-12 w-full">
            {status ?? (method === "mercadopago" ? `Pagar ${soles(q.total)}` : `Enviar pedido · ${soles(q.total)}`)}
          </button>
          <p className="mt-2 text-center text-[12px] text-mute">Producimos con talleres certificados de Gamarra y revisamos cada prenda antes de entregarla.</p>
        </footer>
      </form>
    </div>
  );
}

const input = "h-11 w-full rounded-xl border border-line bg-paper px-3 text-[15px] outline-none transition focus:border-ink";

function Field({ label, error, children }: { label: string; error?: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-[13px] font-medium">{label}</span>
      {children}
      {error && <span className="mt-1 block text-[12.5px] text-bad">{error}</span>}
    </label>
  );
}

function PayOption({ checked, onChange, title, sub }: { checked: boolean; onChange: () => void; title: string; sub: string }) {
  return (
    <label className={`flex cursor-pointer items-start gap-3 rounded-xl border px-3.5 py-3 ${checked ? "border-ink bg-paper" : "border-line"}`}>
      <input type="radio" name="pay" checked={checked} onChange={onChange} className="mt-1 accent-[var(--accent)]" />
      <span>
        <span className="block text-[14px] font-semibold">{title}</span>
        <span className="block text-[12.5px] text-mute">{sub}</span>
      </span>
    </label>
  );
}
