// Customer artwork and rendered mockups. Server-only.
// With BLOB_READ_WRITE_TOKEN files go to Vercel Blob; otherwise to .data/uploads, served by app/files/[name].
import { randomBytes } from "node:crypto";
import { promises as fs } from "node:fs";
import path from "node:path";
import { put } from "@vercel/blob";

export const UPLOAD_DIR = path.join(process.cwd(), ".data", "uploads");
// Vercel functions accept request bodies up to 4.5 MB; the studio shrinks anything larger before sending.
export const MAX_UPLOAD = 4.4 * 1024 * 1024;
// Original artwork goes from the browser straight to Blob, so it can be much larger.
export const MAX_ORIGINAL = 60 * 1024 * 1024;

export const ALLOWED_TYPES: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "image/svg+xml": "svg",
};

export const LOCAL_NAME = /^[a-z0-9]{16}-[a-z0-9._-]{1,60}\.(png|jpg|webp|svg)$/;

const slug = (name: string) =>
  name
    .toLowerCase()
    .replace(/\.[a-z0-9]+$/, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40) || "archivo";

export async function saveUpload(file: File, folder: "arte" | "mockup"): Promise<string> {
  const ext = ALLOWED_TYPES[file.type];
  if (!ext) throw new Error("Unsupported file type");
  const name = `${randomBytes(8).toString("hex")}-${slug(file.name)}.${ext}`;

  if (process.env.BLOB_READ_WRITE_TOKEN) {
    const blob = await put(`${folder}/${name}`, file, { access: "public", contentType: file.type, addRandomSuffix: true });
    return blob.url;
  }
  if (process.env.VERCEL) throw new Error("Connect Vercel Blob (BLOB_READ_WRITE_TOKEN) before deploying.");
  await fs.mkdir(UPLOAD_DIR, { recursive: true });
  await fs.writeFile(path.join(UPLOAD_DIR, name), Buffer.from(await file.arrayBuffer()));
  return `/files/${name}`;
}

/** Only our own uploads may be referenced by an order. */
export function isOurFile(src: string) {
  if (src.startsWith("/files/")) return LOCAL_NAME.test(src.slice(7));
  try {
    const u = new URL(src);
    return u.protocol === "https:" && u.hostname.endsWith(".public.blob.vercel-storage.com");
  } catch {
    return false;
  }
}
