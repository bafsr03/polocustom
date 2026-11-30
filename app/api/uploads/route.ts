import { ALLOWED_TYPES, MAX_UPLOAD, saveUpload } from "@/lib/files";

/** Saves one artwork file or rendered mockup and returns its URL. Orders may only reference these. */
export async function POST(request: Request) {
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return Response.json({ error: "No recibimos el archivo." }, { status: 400 });
  }
  const file = form.get("file");
  const kind = form.get("kind") === "mockup" ? "mockup" : "arte";
  if (!(file instanceof File)) return Response.json({ error: "No recibimos el archivo." }, { status: 400 });
  if (!ALLOWED_TYPES[file.type]) return Response.json({ error: "Sube un PNG, JPG, WEBP o SVG." }, { status: 415 });
  if (file.size > MAX_UPLOAD) return Response.json({ error: "El archivo pesa más de 4 MB." }, { status: 413 });
  try {
    return Response.json({ url: await saveUpload(file, kind) });
  } catch (err) {
    console.error(err);
    return Response.json({ error: "No pudimos guardar el archivo. Inténtalo otra vez." }, { status: 500 });
  }
}
