"use client";

import Link from "next/link";
import { cartCount, useCart } from "@/lib/cart-store";

export default function HeaderCartButton() {
  const n = cartCount(useCart());
  return (
    <Link
      href="/cart"
      aria-label="장바구니"
      className="relative flex shrink-0 items-center gap-1 rounded-full border border-line px-3 py-2 font-bold text-ink hover:border-brand hover:text-brand sm:px-4"
    >
      🛒 <span className="hidden sm:inline">장바구니</span>
      {n > 0 && (
        <span className="absolute -right-2 -top-2 flex h-6 min-w-6 items-center justify-center rounded-full bg-brand px-1.5 text-xs text-white">
          {n}
        </span>
      )}
    </Link>
  );
}
