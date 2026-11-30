import { getPayment } from "@/lib/mercadopago";
import { settle } from "@/lib/orders";

/**
 * Mercado Pago calls this whenever a payment changes. The body is only a hint: we read the payment back
 * from Mercado Pago with our own token, so a forged call can't mark anything paid.
 */
export async function POST(request: Request) {
  const url = new URL(request.url);
  const body = await request.json().catch(() => ({}) as Record<string, unknown>);
  const type = (body.type ?? url.searchParams.get("type") ?? url.searchParams.get("topic")) as string | null;
  const id = String((body.data as { id?: unknown } | undefined)?.id ?? url.searchParams.get("data.id") ?? url.searchParams.get("id") ?? "");
  if (type !== "payment" || !/^\d+$/.test(id)) return new Response(null, { status: 200 });

  try {
    const payment = await getPayment(id);
    if (payment.external_reference) await settle(payment.external_reference, id);
    return new Response(null, { status: 200 });
  } catch (err) {
    console.error("Webhook couldn't settle payment", id, err);
    // A non-2xx makes Mercado Pago retry later.
    return new Response(null, { status: 500 });
  }
}
