"use client";

// The landing page's turning tee: the same viewer as the studio, with a sample design and no editing.
import { useEffect, useMemo, useState } from "react";
import { emptyDesign, type Design } from "@/lib/design";
import { FAMILIES, loadTextFonts } from "./studio/fonts";
import dynamic from "next/dynamic";
import { textAspect, type ImageMap } from "./studio/textures";

// Garment colours that sit well on the clay hero.
const COLORS = ["blanco", "chocolate", "arena", "negro"];

// Keep three.js out of the landing page's first bundle.
const TeeViewer = dynamic(() => import("./studio/TeeViewer"), { ssr: false });

export default function HeroTee() {
  const [images, setImages] = useState<ImageMap>({});
  const [ready, setReady] = useState(false);
  const [i, setI] = useState(0);

  useEffect(() => {
    const img = new Image();
    img.src = "/demo/sol.svg";
    img.decode().then(() => setImages({ sol: img })).catch(() => {});
    loadTextFonts().then(() => setReady(true));
    const t = setInterval(() => setI((n) => (n + 1) % COLORS.length), 4200);
    return () => clearInterval(t);
  }, []);

  const families = useMemo(() => ({ ...FAMILIES }), [ready]); // eslint-disable-line react-hooks/exhaustive-deps
  const design = useMemo<Design>(() => {
    const d = emptyDesign();
    const color = COLORS[i];
    const ink = color === "negro" || color === "chocolate" ? "#fffdf2" : "#2e1414";
    d.color = color;
    d.fit = "boxy";
    d.sides.front = [
      { id: "sol", kind: "image", x: 9, y: 18, w: 8, aspect: 1, rot: 0 },
    ];
    const top = "HECHO EN", big = "PERÚ";
    d.sides.back = [
      { id: "b1", kind: "text", text: top, font: "Mono", fill: ink, x: 0, y: 12, w: 12, aspect: ready ? textAspect(top, "Mono", FAMILIES) : 6, rot: 0 },
      { id: "b2", kind: "text", text: big, font: "Anton", fill: ink, x: 0, y: 21, w: 27, aspect: ready ? textAspect(big, "Anton", FAMILIES) : 3.2, rot: 0 },
      { id: "sol2", kind: "image", x: 0, y: 38, w: 13, aspect: 1, rot: 0 },
    ];
    return d;
  }, [i, ready]);

  const imgs = useMemo(() => (images.sol ? { ...images, sol2: images.sol } : images), [images]);

  return (
    <TeeViewer
      className="absolute inset-0"
      design={design}
      size="M"
      images={imgs}
      families={families}
      backdrop="#b8a39b"
      view="three"
      autoRotate
      locked
    />
  );
}
