import { isAdmin } from "@/lib/admin";
import { jobZipResponse, layerFileResponse } from "@/lib/jobpack";
import { getOrder } from "@/lib/orders";

/** Same download as the workshop gets, for the admin: the whole job as a ZIP, or one file with ?capa=<layer id>. */
export async function GET(req: Request, ctx: RouteContext<"/admin/pedidos/[code]/archivos">) {
  if (!(await isAdmin())) return new Response("No autorizado", { status: 403 });
  const { code } = await ctx.params;
  const o = await getOrder(code);
  if (!o) return new Response("No encontrado", { status: 404 });
  const layer = new URL(req.url).searchParams.get("capa");
  return layer ? layerFileResponse(o, layer) : jobZipResponse(o, "PoloCustom");
}
