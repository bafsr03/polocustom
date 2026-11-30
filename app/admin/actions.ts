"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { ADMIN_COOKIE, adminToken, keyMatches, requireAdmin } from "@/lib/admin";
import { seedDemo } from "@/lib/demo";
import { assignOrder, markPartnerPaid, moveOrder, saveOrderNote } from "@/lib/orders";
import { certifyPartner, getPartner, setPartnerStatus, updatePartner } from "@/lib/partners";
import type { OrderStatus, PartnerStatus } from "@/lib/types";

export async function signIn(form: FormData) {
  const key = String(form.get("key") ?? "");
  if (keyMatches(key)) {
    (await cookies()).set(ADMIN_COOKIE, adminToken(key), {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "strict",
      path: "/admin",
      maxAge: 60 * 60 * 24 * 30,
    });
  }
  redirect("/admin");
}

export async function signOut() {
  (await cookies()).delete({ name: ADMIN_COOKIE, path: "/admin" });
  redirect("/admin");
}

export async function moveOrderAction(form: FormData) {
  await requireAdmin();
  const code = String(form.get("code"));
  await moveOrder(code, String(form.get("to")) as OrderStatus, "admin", { note: String(form.get("note") ?? "") || undefined });
  redirect(`/admin/pedidos/${code}`);
}

export async function assignAction(form: FormData) {
  await requireAdmin();
  const code = String(form.get("code"));
  const partner = await getPartner(String(form.get("partner")));
  if (partner?.status === "certificado") await assignOrder(code, partner);
  redirect(`/admin/pedidos/${code}`);
}

export async function partnerPaidAction(form: FormData) {
  await requireAdmin();
  const code = String(form.get("code"));
  await markPartnerPaid(code);
  redirect(`/admin/pedidos/${code}`);
}

export async function noteAction(form: FormData) {
  await requireAdmin();
  const code = String(form.get("code"));
  await saveOrderNote(code, String(form.get("notes") ?? ""));
  redirect(`/admin/pedidos/${code}`);
}

export async function partnerStatusAction(form: FormData) {
  await requireAdmin();
  const id = String(form.get("id"));
  await setPartnerStatus(id, String(form.get("status")) as PartnerStatus, String(form.get("note") ?? "") || undefined);
  redirect(`/admin/talleres/${id}`);
}

export async function partnerUpdateAction(form: FormData) {
  await requireAdmin();
  const id = String(form.get("id"));
  const rating = Number(form.get("rating"));
  await updatePartner(id, {
    rating: rating >= 1 && rating <= 5 ? rating : undefined,
    notes: String(form.get("notes") ?? "").slice(0, 2000),
    capacityWeek: Math.max(1, Number(form.get("capacityWeek")) || 1),
    minOrder: Math.max(1, Number(form.get("minOrder")) || 1),
  });
  redirect(`/admin/talleres/${id}`);
}

/** Certifies (or re-keys) a partner. The new key comes back to the page once and is never stored in clear. */
export async function certifyAction(_prev: { key?: string }, form: FormData): Promise<{ key?: string }> {
  await requireAdmin();
  const res = await certifyPartner(String(form.get("id")), String(form.get("note") ?? "") || undefined);
  return { key: res?.key };
}

export async function seedAction() {
  await requireAdmin();
  await seedDemo();
  redirect("/admin");
}
