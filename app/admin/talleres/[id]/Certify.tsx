"use client";

import { useActionState } from "react";
import { btn, WhatsAppLink } from "@/components/ui";
import { certifyAction } from "../../actions";

/** Certifies a partner (or issues a new key) and shows the key once, ready to send by WhatsApp. */
export default function Certify({ id, code, phone, contact, rekey }: { id: string; code: string; phone: string; contact: string; rekey: boolean }) {
  const [state, action, pending] = useActionState(certifyAction, {});
  if (state.key) {
    const site = typeof window !== "undefined" ? window.location.origin : "";
    const text = `Hola ${contact.split(" ")[0]}, ¡bienvenido a PoloCustom! Ya estás certificado.\nPortal: ${site}/portal\nCódigo: ${code}\nClave: ${state.key}\nGuárdala; no la compartas.`;
    return (
      <div className="rounded-2xl bg-good/10 p-4">
        <p className="label !text-good">Clave de acceso (se muestra una sola vez)</p>
        <p className="mt-1 font-mono text-[26px] font-bold tracking-wider">{state.key}</p>
        <WhatsAppLink phone={phone} text={text} className={`${btn.primary} mt-3`}>
          Enviar acceso por WhatsApp
        </WhatsAppLink>
      </div>
    );
  }
  return (
    <form action={action} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="id" value={id} />
      {!rekey && <input name="note" placeholder="Nota (ej: muestra aprobada)" className="h-11 flex-1 rounded-xl border border-line bg-paper px-3 text-[14px] outline-none focus:border-ink" />}
      <button disabled={pending} className={rekey ? btn.ghost : btn.primary}>
        {pending ? "…" : rekey ? "Generar nueva clave" : "Certificar y crear acceso"}
      </button>
    </form>
  );
}
