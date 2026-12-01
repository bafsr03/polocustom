"use client";

// Orders this device has opened, kept in localStorage so a customer who wanders off can find their way back.
import { useSyncExternalStore } from "react";

const KEY = "pc-orders";
const EVENT = "pc-orders-change";
const MAX = 10;

export type RecentOrder = { code: string; at: string };

function read(raw: string | null): RecentOrder[] {
  try {
    const list = JSON.parse(raw ?? "[]");
    return Array.isArray(list) ? list.filter((o) => typeof o?.code === "string" && /^PC-[A-Z0-9]{6}$/.test(o.code)) : [];
  } catch {
    return [];
  }
}

export function rememberOrder(code: string) {
  try {
    const list = read(localStorage.getItem(KEY)).filter((o) => o.code !== code);
    localStorage.setItem(KEY, JSON.stringify([{ code, at: new Date().toISOString() }, ...list].slice(0, MAX)));
    window.dispatchEvent(new Event(EVENT));
  } catch {
    // Private mode or storage full: tracking still works by code.
  }
}

export function forgetOrder(code: string) {
  try {
    localStorage.setItem(KEY, JSON.stringify(read(localStorage.getItem(KEY)).filter((o) => o.code !== code)));
    window.dispatchEvent(new Event(EVENT));
  } catch {}
}

function subscribe(cb: () => void) {
  window.addEventListener("storage", cb);
  window.addEventListener(EVENT, cb);
  return () => {
    window.removeEventListener("storage", cb);
    window.removeEventListener(EVENT, cb);
  };
}

const snapshot = () => {
  try {
    return localStorage.getItem(KEY) ?? "";
  } catch {
    return "";
  }
};

/** The orders remembered on this device, newest first. Empty during server render. */
export function useRecentOrders(): RecentOrder[] {
  const raw = useSyncExternalStore(subscribe, snapshot, () => "");
  return read(raw || null);
}
