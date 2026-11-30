"use client";

// Site-wide motion: smooth scrolling on content pages, and scroll-triggered reveals for anything marked
// [data-reveal], .reveal-words or .reveal-fade (see globals.css). Both stay off for reduced-motion users.
import Lenis from "lenis";
import { usePathname } from "next/navigation";
import { useEffect } from "react";

// App-like pages manage their own scrolling (3D canvas, sidebars, tables).
const APP_ROUTES = ["/studio", "/admin", "/portal"];

export default function Motion() {
  const path = usePathname();

  useEffect(() => {
    if (APP_ROUTES.some((r) => path.startsWith(r))) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const lenis = new Lenis({ autoRaf: true, lerp: 0.09 });
    // The menu asks for the page to hold still while it's open.
    const lock = (e: Event) => ((e as CustomEvent<boolean>).detail ? lenis.stop() : lenis.start());
    window.addEventListener("pc-scroll-lock", lock);
    return () => {
      window.removeEventListener("pc-scroll-lock", lock);
      lenis.destroy();
    };
  }, [path]);

  // Reveal on scroll. A mutation observer also catches content that arrives without a route change
  // (a server action re-rendering the same page, data streaming in), so nothing stays hidden.
  useEffect(() => {
    const SELECTOR = "[data-reveal], .reveal-words, .reveal-fade";
    if (!("IntersectionObserver" in window)) {
      document.querySelectorAll(SELECTOR).forEach((el) => el.classList.add("is-in"));
      return;
    }
    const seen = new WeakSet<Element>();
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (!e.isIntersecting) continue;
          e.target.classList.add("is-in");
          io.unobserve(e.target);
        }
      },
      { rootMargin: "0px 0px -4% 0px", threshold: 0.01 },
    );
    const scan = () => {
      document.querySelectorAll(SELECTOR).forEach((el) => {
        if (seen.has(el) || el.classList.contains("is-in")) return;
        seen.add(el);
        io.observe(el);
      });
    };
    scan();
    let queued = false;
    const mo = new MutationObserver(() => {
      if (queued) return;
      queued = true;
      requestAnimationFrame(() => {
        queued = false;
        scan();
      });
    });
    mo.observe(document.body, { childList: true, subtree: true });
    return () => {
      mo.disconnect();
      io.disconnect();
    };
  }, []);

  return null;
}
