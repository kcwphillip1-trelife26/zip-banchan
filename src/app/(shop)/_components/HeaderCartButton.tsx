"use client";

import Link from "next/link";
import { cartCount, useCart } from "@/lib/cart-store";

export default function HeaderCartButton() {
  const n = cartCount(useCart());
  return (
    <Link href="/cart" className="relative flex items-center gap-1 rounded-full border border-line px-4 py-2 font-bold text-ink hover:border-brand hover:text-brand">
      🛒 장바구니
      {n > 0 && (
        <span className="absolute -right-2 -top-2 flex h-6 min-w-6 items-center justify-center rounded-full bg-brand px-1.5 text-xs text-white">
          {n}
        </span>
      )}
    </Link>
  );
}
