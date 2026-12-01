"use client";

// Header: MENU on the left, wordmark in the centre, the call to action on the right. At the top of a page it
// sits flat; once you scroll it lifts into a floating cream bar. The menu is a panel that slides in from the
// left over a blurred page.
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useRecentOrders } from "./orders/recent";
import { Logo, Monogram } from "./ui";

const LINKS = [
  { href: "/", label: "Inicio" },
  { href: "/studio", label: "Diseñar mi polo" },
  { href: "/seguimiento", label: "Seguir mi pedido" },
  { href: "/talleres", label: "Para talleres" },
  { href: "/portal", label: "Portal partners" },
];

const isActive = (path: string, href: string) => (href === "/" ? path === "/" : path === href || path.startsWith(`${href}/`));
const WHATSAPP = process.env.NEXT_PUBLIC_WHATSAPP;

export default function SiteHeader() {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const [lifted, setLifted] = useState(false);
  const closeBtn = useRef<HTMLButtonElement>(null);
  const lastOrder = useRecentOrders()[0];

  useEffect(() => {
    const onScroll = () => setLifted(window.scrollY > 24);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // While the menu is open: Escape closes it, focus moves into it, and the page behind stops scrolling.
  useEffect(() => {
    window.dispatchEvent(new CustomEvent("pc-scroll-lock", { detail: open }));
    if (!open) return;
    closeBtn.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open]);

  const inStudio = path.startsWith("/studio");

  return (
    <>
      <header className={`no-print sticky top-0 z-50 h-14 transition-[padding] duration-700 ease-[var(--ease-out)] ${lifted ? "px-2.5 pt-2" : "px-0 pt-0"}`}>
        <nav
          aria-label="Principal"
          className={`relative grid h-full grid-cols-[1fr_auto_1fr] items-center px-4 transition-[background-color,border-radius,box-shadow,height] duration-700 ease-[var(--ease-out)] md:px-6 ${
            lifted ? "h-12 rounded-lg bg-paper/88 shadow-[0_10px_30px_-18px_rgb(46_20_20/0.45)] backdrop-blur-md" : "bg-transparent"
          }`}
        >
          <button
            type="button"
            onClick={() => setOpen(true)}
            aria-expanded={open}
            aria-controls="site-menu"
            className="group flex items-center gap-3 justify-self-start text-[12.5px] font-medium uppercase tracking-[0.04em] [font-stretch:125%]"
          >
            <span className="flex w-9 flex-col gap-[6px]" aria-hidden>
              <span className="h-px w-full bg-current transition-transform duration-500 ease-[var(--ease-out)] group-hover:translate-x-1" />
              <span className="h-px w-full bg-current transition-transform duration-500 ease-[var(--ease-out)] group-hover:-translate-x-1" />
            </span>
            <span className="hidden sm:inline">Menú</span>
          </button>

          <Link href="/" aria-label="PoloCustom, inicio" className="justify-self-center">
            <Logo wordmarkClass="hidden sm:inline" />
          </Link>

          <div className="justify-self-end">
            {!inStudio && (
              <Link href="/studio" className="btn btn-primary btn-arrow btn-sm h-9 sm:px-4">
                Diseñar
              </Link>
            )}
          </div>
        </nav>
      </header>

      {/* Outside the header: its backdrop blur would otherwise trap these fixed layers inside it. */}
      <div
        aria-hidden
        onClick={() => setOpen(false)}
        className={`no-print fixed inset-0 z-[60] bg-ink/30 backdrop-blur-[6px] transition-opacity duration-500 ease-[var(--ease-out)] ${open ? "opacity-100" : "pointer-events-none opacity-0"}`}
      />
      <aside
        id="site-menu"
        inert={!open}
        aria-label="Menú"
        data-lenis-prevent
        className={`no-print fixed inset-y-2.5 left-2.5 z-[61] flex w-[min(560px,calc(100vw-20px))] flex-col rounded-[10px] bg-paper px-8 pb-8 pt-7 transition-transform duration-[900ms] ease-[var(--ease-out)] md:px-14 md:pt-10 ${
          open ? "translate-x-0" : "-translate-x-[calc(100%+20px)]"
        }`}
      >
        <button ref={closeBtn} type="button" onClick={() => setOpen(false)} aria-label="Cerrar menú" className="group -ml-1 size-11">
          <svg viewBox="0 0 40 40" className="size-full transition-transform duration-500 ease-[var(--ease-out)] group-hover:rotate-90" aria-hidden>
            <path d="M4 4l32 32M36 4L4 36" stroke="currentColor" strokeWidth="1.2" />
          </svg>
        </button>

        <p className="label mt-12 !text-ink">Menú</p>
        <ul className="mt-4 space-y-1">
          {LINKS.map((l, i) => {
            const active = isActive(path, l.href);
            return (
              <li
                key={l.href}
                className={`transition-[opacity,transform] duration-700 ease-[var(--ease-out)] ${open ? "translate-x-0 opacity-100" : "-translate-x-4 opacity-0"}`}
                style={{ transitionDelay: open ? `${180 + i * 70}ms` : "0ms" }}
              >
                <Link href={l.href} onClick={() => setOpen(false)} aria-current={active ? "page" : undefined} className="group flex items-baseline justify-between gap-4 py-1.5">
                  <span className="whitespace-nowrap font-display text-[clamp(28px,5.4vw,40px)] leading-[1.08] transition-transform duration-500 ease-[var(--ease-out)] group-hover:translate-x-2">
                    {l.label}
                  </span>
                  <span className={`label shrink-0 transition-opacity duration-500 ${active ? "!text-accent-ink" : "opacity-0 group-hover:opacity-100"}`}>{active ? "Estás aquí" : "→"}</span>
                </Link>
              </li>
            );
          })}
        </ul>

        {lastOrder && (
          <Link
            href={`/pedido/${lastOrder.code}`}
            onClick={() => setOpen(false)}
            className={`mt-8 flex items-center justify-between rounded-lg border border-line px-4 py-3 transition-[opacity,transform,border-color] duration-700 ease-[var(--ease-out)] hover:border-ink ${open ? "translate-x-0 opacity-100" : "-translate-x-4 opacity-0"}`}
            style={{ transitionDelay: open ? `${180 + LINKS.length * 70}ms` : "0ms" }}
          >
            <span>
              <span className="label block">Tu último pedido</span>
              <span className="font-mono text-[15px] font-semibold">{lastOrder.code}</span>
            </span>
            <span aria-hidden>→</span>
          </Link>
        )}

        <div className="mt-auto flex items-end justify-between gap-6 pt-10">
          <div className="text-[12.5px] uppercase leading-relaxed tracking-[0.03em] [font-stretch:115%]">
            <p className="font-medium">PoloCustom</p>
            <p className="text-mute">Polos personalizados · Lima, Perú</p>
            {WHATSAPP && (
              <a href={`https://wa.me/${WHATSAPP}`} target="_blank" rel="noreferrer" className="link-draw text-mute hover:text-ink">
                WhatsApp +{WHATSAPP}
              </a>
            )}
          </div>
          <Monogram outline className="h-[72px]" />
        </div>
      </aside>
    </>
  );
}
