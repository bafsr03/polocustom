// Typefaces customers can set text in. Loaded only on pages that show the 3D garment.
import { Anton, Bricolage_Grotesque, Permanent_Marker, Playfair_Display, Space_Mono } from "next/font/google";
import type { TextFont } from "@/lib/catalog";
import type { FontFamilies } from "./textures";

const anton = Anton({ weight: "400", subsets: ["latin"] });
const bricolage = Bricolage_Grotesque({ weight: "800", subsets: ["latin"] });
const playfair = Playfair_Display({ weight: "700", style: "italic", subsets: ["latin"] });
const marker = Permanent_Marker({ weight: "400", subsets: ["latin"] });
const mono = Space_Mono({ weight: "700", subsets: ["latin"] });

export const FAMILIES: FontFamilies = {
  Anton: anton.style.fontFamily,
  Bricolage: bricolage.style.fontFamily,
  Playfair: playfair.style.fontFamily,
  Marker: marker.style.fontFamily,
  Mono: mono.style.fontFamily,
};

/** Resolves once every text face is ready to draw on a canvas. */
export function loadTextFonts() {
  const specs: Record<TextFont, string> = {
    Anton: `400 100px ${FAMILIES.Anton}`,
    Bricolage: `800 100px ${FAMILIES.Bricolage}`,
    Playfair: `italic 700 100px ${FAMILIES.Playfair}`,
    Marker: `400 100px ${FAMILIES.Marker}`,
    Mono: `700 100px ${FAMILIES.Mono}`,
  };
  return Promise.all(Object.values(specs).map((s) => document.fonts.load(s).catch(() => []))).then(() => undefined);
}
