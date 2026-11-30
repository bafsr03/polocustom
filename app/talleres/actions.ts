"use server";

import { applyPartner, type ApplyState } from "@/lib/partners";

export async function apply(_prev: ApplyState, form: FormData): Promise<ApplyState> {
  try {
    return await applyPartner(form);
  } catch (err) {
    console.error(err);
    return { error: "No pudimos enviar tu postulación. Inténtalo en un momento o escríbenos por WhatsApp." };
  }
}
