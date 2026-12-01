import { jobZipResponse, layerFileResponse } from "@/lib/jobpack";
import { getOrder } from "@/lib/orders";
import { currentPartner } from "@/lib/partners";

/** The assigned workshop's download: the whole job as a ZIP, or one original file with ?capa=<layer id>. */
export async function GET(req: Request, ctx: RouteContext<"/portal/trabajo/[code]/archivos">) {
  const { code } = await ctx.params;
  const partner = await currentPartner();
  const o = partner ? await getOrder(code) : null;
  if (!partner || !o || o.partnerId !== partner.id) return new Response("No autorizado", { status: 403 });
  const layer = new URL(req.url).searchParams.get("capa");
  return layer ? layerFileResponse(o, layer) : jobZipResponse(o, partner.business);
}
