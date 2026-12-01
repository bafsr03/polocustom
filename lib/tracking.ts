// Finding an order from what a customer remembers: the code (typed in any shape, or a pasted link),
// or, if they lost it, the WhatsApp number plus first name they ordered with. Server-only.
import { listOrders } from "./orders";
import type { Order } from "./types";

const CODE = /^[A-HJ-NP-Z2-9]{6}$/;

/** "pc-kxuaph", "KXUAPH", "PC KXUAPH" or "https://…/pedido/PC-KXUAPH?x=1" → "PC-KXUAPH". Null if it can't be one. */
export function normalizeOrderCode(input: string): string | null {
  let s = input.trim().toUpperCase();
  const fromLink = s.match(/PEDIDO\/(PC-?[A-Z0-9]{6})/);
  if (fromLink) s = fromLink[1];
  s = s.replace(/[^A-Z0-9]/g, "");
  if (s.startsWith("PC") && s.length === 8) s = s.slice(2);
  return CODE.test(s) ? `PC-${s}` : null;
}

const lastNine = (phone: string) => phone.replace(/\D/g, "").slice(-9);
const plain = (s: string) =>
  s
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .trim()
    .toLowerCase();
const firstName = (s: string) => plain(s).split(/\s+/)[0] ?? "";

/**
 * Orders placed with this WhatsApp number and first name, newest first. Both must match, so a phone
 * number alone isn't enough to see someone's orders.
 */
export async function findByContact(phone: string, name: string): Promise<Order[]> {
  const p = lastNine(phone);
  const n = firstName(name);
  if (p.length < 9 || n.length < 2) return [];
  const orders = await listOrders();
  return orders
    .filter((o) => lastNine(o.customer.phone) === p && firstName(o.customer.name) === n)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}
