"use server";

import { redirect } from "next/navigation";
import { getOrder } from "@/lib/orders";
import { findByContact, normalizeOrderCode } from "@/lib/tracking";
import { ORDER_STATUS } from "@/lib/types";

export type TrackState = {
  error?: string;
  found?: { code: string; createdAt: string; status: string }[];
  values?: { code?: string; phone?: string; name?: string };
};

export async function trackByCode(_prev: TrackState, form: FormData): Promise<TrackState> {
  const raw = String(form.get("code") ?? "");
  const code = normalizeOrderCode(raw);
  if (!code) return { error: "Revisa el código: tiene la forma PC-XXXXXX (6 letras o números).", values: { code: raw } };
  if (!(await getOrder(code))) return { error: `No encontramos el pedido ${code}. Revisa el código o búscalo con tu WhatsApp.`, values: { code: raw } };
  redirect(`/pedido/${code}`);
}

export async function trackByContact(_prev: TrackState, form: FormData): Promise<TrackState> {
  const phone = String(form.get("phone") ?? "");
  const name = String(form.get("name") ?? "");
  const values = { phone, name };
  if (phone.replace(/\D/g, "").length < 9) return { error: "Escribe el WhatsApp de 9 dígitos con el que hiciste el pedido.", values };
  if (name.trim().length < 2) return { error: "Escribe tu primer nombre, como lo pusiste en el pedido.", values };

  const orders = await findByContact(phone, name);
  if (!orders.length) return { error: "No encontramos pedidos con ese WhatsApp y nombre. Revisa los datos o escríbenos.", values };
  if (orders.length === 1) redirect(`/pedido/${orders[0].code}`);
  return { values, found: orders.slice(0, 20).map((o) => ({ code: o.code, createdAt: o.createdAt, status: ORDER_STATUS[o.status].label })) };
}
