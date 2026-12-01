"use client";

// On the order page: remembers the order on this device and lets the customer copy or send themselves the link.
import { useEffect, useState } from "react";
import { rememberOrder } from "./recent";

export default function KeepOrder({ code, url }: { code: string; url: string }) {
  const [copied, setCopied] = useState(false);
  const [showUrl, setShowUrl] = useState(false);

  useEffect(() => rememberOrder(code), [code]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      setShowUrl(true);
    }
  }

  return (
    <div className="rounded-2xl border border-line bg-paper p-5 text-[14px]">
      <p className="font-semibold">Sigue tu pedido cuando quieras</p>
      <p className="mt-1 text-[13px] text-mute">
        Guarda este enlace, o entra a <b className="font-medium text-ink">Seguir mi pedido</b> en el menú con tu código{" "}
        <span className="font-mono text-ink">{code}</span>.
      </p>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <button type="button" onClick={copy} className="btn btn-ghost btn-sm h-10 bg-paper">
          {copied ? "¡Copiado!" : "Copiar enlace"}
        </button>
        <a
          href={`https://wa.me/?text=${encodeURIComponent(`Mi pedido PoloCustom ${code}: ${url}`)}`}
          target="_blank"
          rel="noreferrer"
          className="btn btn-ghost btn-sm h-10 bg-paper"
        >
          Enviármelo por WhatsApp
        </a>
      </div>
      {showUrl && (
        <input readOnly value={url} onFocus={(e) => e.currentTarget.select()} autoFocus className="mt-2 h-9 w-full rounded-md border border-line bg-paper px-2 font-mono text-[12px]" />
      )}
    </div>
  );
}
