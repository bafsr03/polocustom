import { SHIPPING, type ShipId } from "@/lib/catalog";
import { StoreNotConfigured } from "@/lib/db";
import { sanitizeDesign } from "@/lib/design";
import { isOurFile } from "@/lib/files";
import { PaymentsNotConfigured } from "@/lib/mercadopago";
import { checkCustomer, checkoutUrl, createOrder } from "@/lib/orders";
import type { Customer, Order } from "@/lib/types";

/** Creates an order from the studio. Prices are recomputed here; nothing the browser says about money is used. */
export async function POST(request: Request) {
  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "No pudimos leer el pedido. Recarga la página e inténtalo otra vez." }, { status: 400 });
  }

  const design = sanitizeDesign(body.design, isOurFile);
  if (!design) return Response.json({ error: "El diseño no es válido. Vuelve a subir tus archivos." }, { status: 422 });
  const customer = (body.customer ?? {}) as Partial<Customer>;
  const errors = checkCustomer(customer);
  if (Object.keys(errors).length) return Response.json({ errors, error: Object.values(errors)[0] }, { status: 422 });

  const ship = (body.ship as ShipId) in SHIPPING ? (body.ship as ShipId) : "lima";
  const mpOn = !!process.env.MP_ACCESS_TOKEN;
  const method: Order["payment"]["method"] = body.method === "mercadopago" && mpOn ? "mercadopago" : "coordinar";
  const rawMockups = (body.mockups ?? {}) as Record<string, unknown>;
  const mockups: Order["mockups"] = {};
  for (const side of ["front", "back"] as const) {
    const src = rawMockups[side];
    if (typeof src === "string" && isOurFile(src)) mockups[side] = src;
  }

  try {
    const created = await createOrder({ design, sizes: (body.sizes ?? {}) as Record<string, number>, ship, method, customer, mockups });
    if ("error" in created) return Response.json({ error: created.error }, { status: 422 });
    const { order } = created;
    if (method !== "mercadopago") return Response.json({ code: order.code });

    const url = await checkoutUrl(order, process.env.SITE_URL ?? new URL(request.url).origin);
    return Response.json({ code: order.code, url });
  } catch (err) {
    if (err instanceof StoreNotConfigured || err instanceof PaymentsNotConfigured) {
      return Response.json({ error: "Los pedidos aún no están activados. Escríbenos por WhatsApp." }, { status: 503 });
    }
    console.error(err);
    return Response.json({ error: "No pudimos registrar el pedido. Espera un momento e inténtalo otra vez." }, { status: 502 });
  }
}
