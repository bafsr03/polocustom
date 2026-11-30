import type { Metadata } from "next";
import Studio from "@/components/studio/Studio";

export const metadata: Metadata = {
  title: "Diseña tu polo en 3D",
  description: "Sube tu logo, colócalo en un polo 3D, elige tela, técnica y tallas, y ve el precio en vivo.",
};

export default function StudioPage() {
  return <Studio mpEnabled={!!process.env.MP_ACCESS_TOKEN} whatsapp={process.env.NEXT_PUBLIC_WHATSAPP} />;
}
