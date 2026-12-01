import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";
import { ALLOWED_TYPES, MAX_ORIGINAL } from "@/lib/files";

/**
 * Issues short-lived tokens so the browser can send an original artwork file straight to Vercel Blob.
 * Files of any size up to MAX_ORIGINAL skip our function, which can only receive 4.5 MB.
 */
export async function POST(request: Request) {
  if (!process.env.BLOB_READ_WRITE_TOKEN) return Response.json({ error: "Blob no configurado" }, { status: 501 });
  try {
    const body = (await request.json()) as HandleUploadBody;
    const result = await handleUpload({
      body,
      request,
      onBeforeGenerateToken: async (pathname) => {
        if (!pathname.startsWith("arte/")) throw new Error("Ruta no permitida");
        return { allowedContentTypes: Object.keys(ALLOWED_TYPES), maximumSizeInBytes: MAX_ORIGINAL, addRandomSuffix: true };
      },
    });
    return Response.json(result);
  } catch (err) {
    return Response.json({ error: err instanceof Error ? err.message : "No pudimos subir el archivo." }, { status: 400 });
  }
}
