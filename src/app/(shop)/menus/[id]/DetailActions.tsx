"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { cart } from "@/lib/cart-store";

/** price = 할인가(결제 단가), list_price = 정가 */
type Item = { id: number; name: string; price: number; list_price: number; discount_rate: number; image_url: string | null };

export default function DetailActions({ item, soldOut }: { item: Item; soldOut: boolean }) {
  const router = useRouter();
  const [qty, setQty] = useState(1);
  const [added, setAdded] = useState(false);

  if (soldOut) {
    return <button disabled className="w-full rounded-2xl bg-gray-200 py-4 text-lg font-bold text-gray-500">오늘은 품절이에요</button>;
  }

  return (
    <div className="space-y-4 rounded-3xl border border-line bg-white p-5">
      <div className="flex items-center justify-between">
        <span className="font-bold text-ink">수량</span>
        <div className="flex items-center rounded-full border border-line">
          <button type="button" onClick={() => setQty((q) => Math.max(1, q - 1))} className="h-10 w-10 text-xl text-sub hover:text-brand" aria-label="수량 줄이기">−</button>
          <span className="w-10 text-center font-bold" aria-live="polite">{qty}</span>
          <button type="button" onClick={() => setQty((q) => Math.min(20, q + 1))} className="h-10 w-10 text-xl text-sub hover:text-brand" aria-label="수량 늘리기">+</button>
        </div>
      </div>
      <p className="flex items-center justify-between border-t border-line pt-4">
        <span className="text-sub">총 금액</span>
        <span className="text-right">
          {item.discount_rate > 0 && (
            <s className="block text-sm text-gray-400">{(item.list_price * qty).toLocaleString()}원</s>
          )}
          <b className="text-2xl text-brand">{(item.price * qty).toLocaleString()}원</b>
        </span>
      </p>
      <div className="grid grid-cols-2 gap-3">
        <button
          type="button"
          onClick={() => {
            cart.add(item, qty);
            setAdded(true);
            setTimeout(() => setAdded(false), 1500);
          }}
          className={`rounded-2xl border-2 py-4 font-extrabold transition ${added ? "border-green-600 bg-green-600 text-white" : "border-brand text-brand hover:bg-brand/5"}`}
        >
          {added ? "✓ 담았어요" : "🛒 장바구니 담기"}
        </button>
        <button
          type="button"
          onClick={() => {
            cart.add(item, qty);
            router.push("/checkout");
          }}
          className="rounded-2xl bg-brand py-4 font-extrabold text-white shadow-lg hover:bg-brand-hover"
        >
          바로 주문하기
        </button>
      </div>
    </div>
  );
}
