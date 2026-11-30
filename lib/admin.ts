// The admin is one shared key, kept in an httpOnly cookie. Server-only.
import { createHash, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

export const ADMIN_COOKIE = "pc_admin";

// The cookie holds a hash of the key, so the key itself never sits in the browser.
export const adminToken = (key: string) => createHash("sha256").update(`polocustom-admin:${key}`).digest("hex");

export function keyMatches(given: string) {
  const key = process.env.ADMIN_KEY;
  if (!key) return false;
  const a = Buffer.from(adminToken(given)), b = Buffer.from(adminToken(key));
  return timingSafeEqual(a, b);
}

export async function isAdmin() {
  const key = process.env.ADMIN_KEY;
  return !!key && (await cookies()).get(ADMIN_COOKIE)?.value === adminToken(key);
}

export async function requireAdmin() {
  if (!(await isAdmin())) redirect("/admin");
}
