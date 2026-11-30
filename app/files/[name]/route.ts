import { promises as fs } from "node:fs";
import path from "node:path";
import { LOCAL_NAME, UPLOAD_DIR } from "@/lib/files";

const TYPES: Record<string, string> = { png: "image/png", jpg: "image/jpeg", webp: "image/webp", svg: "image/svg+xml" };

/** Serves uploads saved locally (development, or any deploy without Vercel Blob). */
export async function GET(_req: Request, ctx: RouteContext<"/files/[name]">) {
  const { name } = await ctx.params;
  if (!LOCAL_NAME.test(name)) return new Response("Not found", { status: 404 });
  try {
    const data = await fs.readFile(path.join(UPLOAD_DIR, name));
    const ext = name.split(".").pop()!;
    return new Response(new Uint8Array(data), {
      headers: {
        "Content-Type": TYPES[ext],
        "Cache-Control": "private, max-age=31536000, immutable",
        "X-Content-Type-Options": "nosniff",
        // Customer SVGs can carry scripts: never let one run on this origin.
        "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; img-src data:; sandbox",
      },
    });
  } catch {
    return new Response("Not found", { status: 404 });
  }
}
