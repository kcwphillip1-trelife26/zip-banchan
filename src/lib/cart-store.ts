"use client";

import { useSyncExternalStore } from "react";

/**
 * 장바구니 (브라우저 localStorage).
 * 여기 저장된 가격은 "화면 표시용"이고, 결제 금액은 서버가 DB 가격으로 다시 계산합니다.
 */
export type CartItem = {
  id: number;
  name: string;
  price: number; // 담을 때의 결제 단가 (할인가)
  list_price?: number; // 담을 때의 정가 (할인 표시용)
  discount_rate?: number;
  image_url: string | null;
  qty: number;
};

const KEY = "jb_cart_v1";
const OWNER_KEY = "jb_cart_owner"; // 이 장바구니를 채운 로그인 세션 ("guest" 또는 "u{회원}:{세션}")
const EMPTY: CartItem[] = [];
let cache: CartItem[] | null = null;
const listeners = new Set<() => void>();

function read(): CartItem[] {
  if (cache) return cache;
  try {
    const parsed = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    cache = Array.isArray(parsed) ? parsed : [];
  } catch {
    cache = [];
  }
  return cache!;
}

function write(next: CartItem[]) {
  cache = next;
  localStorage.setItem(KEY, JSON.stringify(next));
  listeners.forEach((l) => l());
}

function subscribe(l: () => void) {
  listeners.add(l);
  const onStorage = (e: StorageEvent) => {
    if (e.key === KEY) {
      cache = null; // 다른 탭에서 바뀜
      l();
    }
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(l);
    window.removeEventListener("storage", onStorage);
  };
}

const noop = () => () => {};
/** 브라우저에서 장바구니를 읽을 수 있게 됐는지 (서버 HTML 에서 "빈 장바구니"가 잠깐 보이는 것 방지) */
export function useCartReady() {
  return useSyncExternalStore(noop, () => true, () => false);
}

export function useCart() {
  return useSyncExternalStore(subscribe, read, () => EMPTY);
}

export const cart = {
  add(item: Omit<CartItem, "qty">, qty = 1) {
    const items = read();
    const found = items.find((i) => i.id === item.id);
    write(
      found
        ? items.map((i) => (i.id === item.id ? { ...i, qty: Math.min(20, i.qty + qty) } : i))
        : [...items, { ...item, qty: Math.min(20, qty) }]
    );
  },
  addMany(list: (Omit<CartItem, "qty"> & { qty: number })[]) {
    list.forEach((i) => cart.add(i, i.qty));
  },
  setQty(id: number, qty: number) {
    write(qty <= 0 ? read().filter((i) => i.id !== id) : read().map((i) => (i.id === id ? { ...i, qty: Math.min(20, qty) } : i)));
  },
  remove(id: number) {
    write(read().filter((i) => i.id !== id));
  },
  clear() {
    write([]);
  },
  /**
   * 로그인 상태가 바뀌었을 때 호출.
   * - 로그아웃(회원 → 비회원), 다른 계정/새 로그인(회원A세션 → 회원B 또는 같은 회원의 새 세션) → 장바구니 비움
   * - 비회원으로 담은 뒤 로그인(guest → 회원) → 유지 (주문하려고 로그인하는 흐름이 끊기지 않게)
   */
  syncOwner(sessionKey: string) {
    const owner = localStorage.getItem(OWNER_KEY);
    const keepGuestCart = owner === "guest" && sessionKey !== "guest";
    if (owner && owner !== sessionKey && !keepGuestCart) write([]);
    localStorage.setItem(OWNER_KEY, sessionKey);
  },
};

export const cartCount = (items: CartItem[]) => items.reduce((s, i) => s + i.qty, 0);
export const cartTotal = (items: CartItem[]) => items.reduce((s, i) => s + i.price * i.qty, 0);
