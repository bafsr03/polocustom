// Small shared pieces for the site, the portal and the admin.
import Link from "next/link";
import { colorById } from "@/lib/catalog";
import type { Tone } from "@/lib/types";

const TONES: Record<Tone, string> = {
  neutral: "bg-ink/6 text-ink/70",
  warn: "bg-apricot/45 text-[#8a3b06]",
  info: "bg-[#dfe3d4] text-[#3d4a2f]",
  work: "bg-accent/25 text-ink",
  good: "bg-good/12 text-good",
  bad: "bg-bad/10 text-bad",
};

export function Chip({ tone = "neutral", children }: { tone?: Tone; children: React.ReactNode }) {
  return <span className={`inline-flex h-6 items-center rounded-md px-2 font-mono text-[10.5px] font-medium uppercase tracking-[0.06em] ${TONES[tone]}`}>{children}</span>;
}

/**
 * The PC monogram, drawn from /brand/monogram.svg (or the line version, monogram-outline.svg) as a mask
 * so it takes the text colour around it (cocoa on cream, cream on the dark sections).
 */
export function Monogram({ className = "", outline = false }: { className?: string; outline?: boolean }) {
  const mask = `url(/brand/${outline ? "monogram-outline" : "monogram"}.svg) center / contain no-repeat`;
  return (
    <span
      aria-hidden
      className={`inline-block bg-current ${outline ? "aspect-[2009/2208]" : "aspect-[1961/2160]"} ${className}`}
      style={{ mask, WebkitMask: mask }}
    />
  );
}

export function Logo({ className = "", compact = false, wordmarkClass = "" }: { className?: string; compact?: boolean; wordmarkClass?: string }) {
  return (
    <span className={`inline-flex items-center gap-2.5 ${className}`}>
      <Monogram className="h-[36px]" />
      {!compact && <span className={`text-[16px] font-medium uppercase tracking-[0.06em] [font-stretch:125%] ${wordmarkClass}`}>PoloCustom</span>}
    </span>
  );
}

/** A flat tee drawing in the garment colour, used where no rendered mockup exists. */
export function TeeThumb({ color, className = "" }: { color: string; className?: string }) {
  const c = colorById(color);
  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden>
      <rect width="100" height="100" fill="#ece7dd" />
      <path
        d="M37 16 18 25l-8 20 13 5 4-9v47h46V41l4 9 13-5-8-20-19-9c-2 5-7 8-13 8s-11-3-13-8Z"
        fill={c.hex}
        stroke="rgba(0,0,0,.18)"
        strokeWidth="1"
      />
    </svg>
  );
}

export function Mockup({ src, color, alt, className = "" }: { src?: string; color: string; alt: string; className?: string }) {
  // eslint-disable-next-line @next/next/no-img-element
  return src ? <img src={src} alt={alt} className={`bg-[#ece7dd] object-cover ${className}`} /> : <TeeThumb color={color} className={className} />;
}

export const btn = {
  primary: "btn btn-primary btn-arrow",
  dark: "btn btn-dark",
  ghost: "btn btn-ghost",
  small: "btn btn-ghost btn-sm bg-paper",
};

export const field = "h-11 w-full rounded-md border border-line bg-paper px-3 text-[15px] outline-none transition-colors duration-300 focus:border-ink";

export function WhatsAppLink({ phone, text, className, children }: { phone: string; text?: string; className?: string; children: React.ReactNode }) {
  const digits = phone.replace(/\D/g, "");
  const intl = digits.length === 9 ? `51${digits}` : digits;
  return (
    <a href={`https://wa.me/${intl}${text ? `?text=${encodeURIComponent(text)}` : ""}`} target="_blank" rel="noreferrer" className={className}>
      {children}
    </a>
  );
}

export function Stat({ label, value, sub, className = "bg-paper" }: { label: string; value: React.ReactNode; sub?: React.ReactNode; className?: string }) {
  return (
    <div className={`rounded-lg p-4 pt-0 ${className}`}>
      <div className="mb-3 h-px bg-accent" />
      <p className="label !text-ink">{label}</p>
      <p className="mt-2 font-display text-[28px] leading-none">{value}</p>
      {sub && <p className="mt-1.5 text-[12.5px] text-mute">{sub}</p>}
    </div>
  );
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <p className="rounded-lg border border-dashed border-line px-4 py-8 text-center text-[14px] text-mute">{children}</p>;
}

export function BackLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link href={href} className="text-[13px] text-mute hover:text-ink">
      ← {children}
    </Link>
  );
}

export const fmtDate = (iso: string | Date, withTime = false) =>
  new Date(iso).toLocaleDateString("es-PE", { day: "numeric", month: "short", ...(withTime ? { hour: "2-digit", minute: "2-digit" } : {}), timeZone: "America/Lima" });
