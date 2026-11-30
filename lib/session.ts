// Signed cookies and partner access keys. Server-only.
import { createHmac, randomBytes, randomInt, scryptSync, timingSafeEqual } from "node:crypto";

function secret() {
  const s = process.env.SESSION_SECRET || process.env.ADMIN_KEY;
  if (s) return s;
  if (process.env.NODE_ENV === "production") throw new Error("Set SESSION_SECRET.");
  return "polocustom-dev-only-secret";
}

const mac = (v: string) => createHmac("sha256", secret()).update(v).digest("base64url");

export const sign = (value: string) => `${value}.${mac(value)}`;

export function unsign(signed: string | undefined): string | null {
  if (!signed) return null;
  const i = signed.lastIndexOf(".");
  if (i < 1) return null;
  const value = signed.slice(0, i);
  const a = Buffer.from(signed.slice(i + 1)), b = Buffer.from(mac(value));
  return a.length === b.length && timingSafeEqual(a, b) ? value : null;
}

// No 0/O, 1/I/L: keys get read out over WhatsApp and typed on phones.
const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export const randomCode = (n: number) => Array.from({ length: n }, () => ALPHABET[randomInt(ALPHABET.length)]).join("");

/** A partner's portal key, shown once when they're certified. Format XXXX-XXXX. */
export const newAccessKey = () => `${randomCode(4)}-${randomCode(4)}`;
export const normalizeKey = (k: string) => k.toUpperCase().replace(/[^A-Z0-9]/g, "").replace(/^(.{4})(.{4})$/, "$1-$2");

export function hashKey(key: string, salt = randomBytes(16).toString("hex")) {
  return `${salt}:${scryptSync(normalizeKey(key), salt, 32).toString("hex")}`;
}

export function checkKey(key: string, stored: string | undefined) {
  if (!stored) return false;
  const [salt, hash] = stored.split(":");
  const a = Buffer.from(hashKey(key, salt).split(":")[1], "hex"), b = Buffer.from(hash, "hex");
  return a.length === b.length && timingSafeEqual(a, b);
}
