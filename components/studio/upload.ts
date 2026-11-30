// Getting artwork into the studio and onto the server. Browser-only.

export const ACCEPT = "image/png,image/jpeg,image/webp,image/svg+xml";
const LIMIT = 4.4 * 1024 * 1024;

/** Shrinks oversized rasters so each upload fits a serverless request (4.5 MB). Vectors pass as they are. */
export async function prepareArtwork(file: File): Promise<File> {
  if (!ACCEPT.split(",").includes(file.type)) throw new Error("Sube un PNG, JPG, WEBP o SVG.");
  if (file.size <= LIMIT) return file;
  if (file.type === "image/svg+xml") throw new Error("Ese SVG pesa más de 4 MB. Simplifícalo o expórtalo como PNG.");

  const bitmap = await createImageBitmap(file);
  let max = 4200;
  for (let attempt = 0; attempt < 5; attempt++, max = Math.round(max * 0.8)) {
    const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/webp", 0.92));
    if (blob && blob.size <= LIMIT) {
      const ext = blob.type === "image/webp" ? "webp" : "png";
      return new File([blob], file.name.replace(/\.[^.]+$/, "") + `.${ext}`, { type: blob.type });
    }
  }
  throw new Error("No pudimos reducir esa imagen. Prueba con una más liviana.");
}

export async function loadImage(file: Blob): Promise<{ img: HTMLImageElement; url: string; aspect: number }> {
  const url = URL.createObjectURL(file);
  const img = new Image();
  img.src = url;
  await img.decode();
  const aspect = img.naturalWidth && img.naturalHeight ? img.naturalWidth / img.naturalHeight : 1;
  return { img, url, aspect };
}

export async function uploadFile(file: Blob, name: string, kind: "arte" | "mockup"): Promise<string> {
  const body = new FormData();
  body.set("file", file instanceof File ? file : new File([file], name, { type: file.type }));
  body.set("kind", kind);
  const res = await fetch("/api/uploads", { method: "POST", body });
  const data = (await res.json().catch(() => ({}))) as { url?: string; error?: string };
  if (!res.ok || !data.url) throw new Error(data.error ?? "No pudimos subir un archivo. Inténtalo otra vez.");
  return data.url;
}

export function download(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
