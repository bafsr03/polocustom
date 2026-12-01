import { getPayment, validSignature } from "@/lib/mercadopago";
import { flagReversal, settle } from "@/lib/orders";

const REVERSED = new Set(["refunded", "charged_back", "in_mediation"]);

/**
 * Mercado Pago calls this whenever a payment changes. The body is only a hint: we read the payment back
 * from Mercado Pago with our own token, so a forged call can't mark anything paid. With MP_WEBHOOK_SECRET
 * set we also reject calls whose signature doesn't match.
 */
export async function POST(request: Request) {
  const url = new URL(request.url);
  const body = await request.json().catch(() => ({}) as Record<string, unknown>);
  const type = (body.type ?? url.searchParams.get("type") ?? url.searchParams.get("topic")) as string | null;
  const id = String(url.searchParams.get("data.id") ?? (body.data as { id?: unknown } | undefined)?.id ?? url.searchParams.get("id") ?? "");
  if (type !== "payment" || !/^\d+$/.test(id)) return new Response(null, { status: 200 });
  if (!validSignature(request, id)) {
    console.warn("Webhook with a bad signature, ignored", id);
    return new Response(null, { status: 401 });
  }

  try {
    const payment = await getPayment(id);
    if (payment.external_reference) {
      if (payment.status === "approved") await settle(payment.external_reference, payment);
      else if (REVERSED.has(payment.status)) await flagReversal(payment);
    }
    return new Response(null, { status: 200 });
  } catch (err) {
    console.error("Webhook couldn't settle payment", id, err);
    // A non-2xx makes Mercado Pago retry later.
    return new Response(null, { status: 500 });
  }
}
