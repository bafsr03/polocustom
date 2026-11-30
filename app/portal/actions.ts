"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getOrder, moveOrder } from "@/lib/orders";
import { currentPartner, PARTNER_COOKIE, partnerSignIn, updatePartner } from "@/lib/partners";
import type { OrderStatus } from "@/lib/types";

export async function signIn(_prev: { error?: string }, form: FormData): Promise<{ error?: string }> {
  const ok = await partnerSignIn(String(form.get("code") ?? ""), String(form.get("key") ?? ""));
  if (!ok) return { error: "Código o clave incorrectos. Si perdiste tu clave, escríbenos." };
  redirect("/portal");
}

export async function signOut() {
  (await cookies()).delete({ name: PARTNER_COOKIE, path: "/" });
  redirect("/portal");
}

/** Accept, decline or finish a job. Only the assigned partner can, and only along the allowed moves. */
export async function jobAction(form: FormData) {
  const partner = await currentPartner();
  if (!partner || partner.status !== "certificado") redirect("/portal");
  const code = String(form.get("code") ?? "");
  const to = String(form.get("to") ?? "") as OrderStatus;
  const order = await getOrder(code);
  if (!order || order.partnerId !== partner.id) redirect("/portal");
  const note =
    to === "en_produccion" ? `Aceptado por ${partner.business}` : to === "confirmado" ? `Rechazado por ${partner.business}` : `Terminado por ${partner.business}`;
  await moveOrder(code, to, "taller", { partnerId: partner.id, note });
  const back = String(form.get("back") ?? "");
  redirect(back.startsWith("/portal") ? back : "/portal");
}

export async function toggleAccepting() {
  const partner = await currentPartner();
  if (!partner || partner.status !== "certificado") redirect("/portal");
  await updatePartner(partner.id, { accepting: !partner.accepting });
  redirect("/portal");
}
