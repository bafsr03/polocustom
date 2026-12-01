// Mercado Pago Checkout Pro over plain REST. Server-only: never import from a client component.
// Endpoints and fields follow the official SDK (github.com/mercadopago/sdk-nodejs).

import { createHmac, timingSafeEqual } from "node:crypto";

const API = "https://api.mercadopago.com";

export class PaymentsNotConfigured extends Error {}

function token() {
  const t = process.env.MP_ACCESS_TOKEN;
  if (!t) throw new PaymentsNotConfigured("MP_ACCESS_TOKEN is not set.");
  return t;
}

async function mp<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`${API}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${token()}`,
      "Content-Type": "application/json",
      ...(init.method && init.method !== "GET" ? { "X-Idempotency-Key": crypto.randomUUID() } : {}),
      ...init.headers,
    },
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Mercado Pago ${init.method ?? "GET"} ${path} failed: ${res.status} ${await res.text()}`);
  return res.json() as Promise<T>;
}

export type PreferenceItem = {
  id: string;
  title: string;
  description?: string;
  picture_url?: string;
  quantity: number;
  currency_id: string;
  unit_price: number;
};

export type PreferenceRequest = {
  items: PreferenceItem[];
  payer?: { name?: string; surname?: string; email?: string; phone?: { area_code?: string; number?: string } };
  back_urls?: { success: string; pending: string; failure: string };
  auto_return?: "approved";
  external_reference?: string;
  statement_descriptor?: string;
  notification_url?: string;
  metadata?: Record<string, unknown>;
};

export const createPreference = (body: PreferenceRequest) =>
  mp<{ id: string; init_point: string; sandbox_init_point: string }>("/checkout/preferences/", {
    method: "POST",
    body: JSON.stringify(body),
  });

/**
 * True when the Access Token belongs to a Mercado Pago test seller. Test sellers only accept payments from
 * test buyers, and Mercado Pago rejects checkouts that carry a real buyer email ("e-mail corporativo"),
 * so in test mode we leave the buyer's details out of the preference. Cached per server instance.
 */
let testSeller: Promise<boolean> | undefined;
export function isTestSeller() {
  testSeller ??= mp<{ tags?: string[] }>("/users/me")
    .then((u) => !!u.tags?.includes("test_user"))
    .catch(() => {
      testSeller = undefined;
      return false;
    });
  return testSeller;
}

export type Payment = {
  id: number;
  status: string;
  status_detail?: string;
  date_created?: string;
  transaction_amount?: number;
  external_reference?: string;
  metadata?: Record<string, unknown>;
  payer?: { email?: string };
};

export const getPayment = (id: string) => mp<Payment>(`/v1/payments/${encodeURIComponent(id)}`);

/**
 * The payment that settles an order code. A buyer can fail a card and retry, so there may be several attempts:
 * prefer an approved one, otherwise the latest.
 */
export const findOrder = (code: string) =>
  mp<{ results?: Payment[] }>(
    `/v1/payments/search?sort=date_created&criteria=desc&limit=10&external_reference=${encodeURIComponent(code)}`,
  ).then((r) => r.results?.find((p) => p.status === "approved") ?? r.results?.[0] ?? null);

/**
 * Checks the `x-signature` header Mercado Pago puts on webhooks, using the "clave secreta" from
 * Tus integraciones > Webhooks. Returns true when no secret is configured (we re-read the payment anyway).
 * Manifest format: `id:<data.id>;request-id:<x-request-id>;ts:<ts>;`, HMAC-SHA256 hex in `v1`.
 */
export function validSignature(request: Request, dataId: string) {
  const secret = process.env.MP_WEBHOOK_SECRET;
  if (!secret) return true;
  const header = request.headers.get("x-signature") ?? "";
  const parts = Object.fromEntries(header.split(",").map((kv) => kv.trim().split("=", 2) as [string, string]));
  if (!parts.ts || !parts.v1) return false;
  const requestId = request.headers.get("x-request-id");
  const id = /[a-z]/i.test(dataId) ? dataId.toLowerCase() : dataId;
  const manifest = `id:${id};${requestId ? `request-id:${requestId};` : ""}ts:${parts.ts};`;
  const mac = createHmac("sha256", secret).update(manifest).digest();
  const sent = Buffer.from(parts.v1, "hex");
  return sent.length === mac.length && timingSafeEqual(sent, mac);
}
