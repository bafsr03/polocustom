import type { Metadata, Viewport } from "next";
import { Archivo, Geist_Mono } from "next/font/google";
import Motion from "@/components/Motion";
import SiteHeader from "@/components/SiteHeader";
import { WhatsAppLink } from "@/components/ui";
import "./globals.css";

// Archivo's width axis gives both the regular body text and the expanded display cut.
const archivo = Archivo({ variable: "--font-archivo", subsets: ["latin"], axes: ["wdth"] });
const mono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  metadataBase: new URL(process.env.SITE_URL || "http://localhost:3000"),
  title: { default: "PoloCustom · Polos personalizados en 3D", template: "%s · PoloCustom" },
  description:
    "Diseña tu polo en 3D con tu propio logo o arte, desde 1 unidad hasta cientos. Lo producen talleres certificados y lo revisamos prenda por prenda antes de entregarlo.",
  openGraph: { siteName: "PoloCustom", locale: "es_PE", type: "website" },
};

export const viewport: Viewport = { themeColor: "#f5f2e5" };

const WHATSAPP = process.env.NEXT_PUBLIC_WHATSAPP;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es" className={`${archivo.variable} ${mono.variable} antialiased`}>
      <body className="min-h-svh">
        <SiteHeader />
        {children}
        <Motion />
        {WHATSAPP && (
          <WhatsAppLink
            phone={WHATSAPP}
            text="Hola, quiero información sobre polos personalizados"
            className="no-print fixed bottom-4 right-4 z-30 grid size-12 place-items-center rounded-full bg-ink text-paper shadow-lg transition-transform duration-500 ease-[var(--ease-out)] hover:scale-105"
          >
            <svg viewBox="0 0 24 24" className="size-6" fill="currentColor" aria-label="WhatsApp">
              <path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm5.3 14.1c-.2.6-1.3 1.2-1.8 1.2-.5.1-1 .2-3.4-.7-2.8-1.1-4.6-4-4.8-4.2-.1-.2-1.1-1.5-1.1-2.9s.7-2 1-2.3c.2-.3.5-.3.7-.3h.5c.2 0 .4 0 .6.5l.8 2c.1.2.1.4 0 .5l-.3.5-.4.4c-.1.1-.3.3-.1.6.2.3.7 1.2 1.6 2 1.1 1 2 1.3 2.3 1.4.3.2.5.1.6 0l.9-1.1c.2-.3.4-.2.7-.1l1.9.9c.3.1.5.2.5.3.1.1.1.7-.2 1.3Z" />
            </svg>
          </WhatsAppLink>
        )}
      </body>
    </html>
  );
}
