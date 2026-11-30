// Mercado Pago Checkout Pro over plain REST. Server-only: never import from a client component.
// Endpoints and fields follow the official SDK (github.com/mercadopago/sdk-nodejs).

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

/** The most recent payment for an order code (a buyer can retry, so take the latest). */
export const findOrder = (code: string) =>
  mp<{ results?: Payment[] }>(
    `/v1/payments/search?sort=date_created&criteria=desc&limit=5&external_reference=${encodeURIComponent(code)}`,
  ).then((r) => r.results?.[0] ?? null);
