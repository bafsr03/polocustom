"use server";

import { redirect } from "next/navigation";
import { checkoutUrl, getOrder } from "@/lib/orders";

/** Opens a fresh Mercado Pago checkout for an unpaid order (the first one may have expired or been closed). */
export async function payOrder(form: FormData) {
  const order = await getOrder(String(form.get("code") ?? ""));
  if (!order || order.status !== "por_pagar") redirect("/");
  redirect(await checkoutUrl(order, process.env.SITE_URL ?? ""));
}
