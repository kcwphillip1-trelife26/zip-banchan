"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { cart, useCart } from "@/lib/cart-store";
import { Price } from "./MenuBadges";
import { toCartItem, type ShopMenu } from "./shop-menu";

/** '오늘의 할인' 배너를 누르면 열리는 창: 할인 반찬 전체 목록 + 바로 담기 */
export default function DealPicker({ deals, onClose }: { deals: ShopMenu[]; onClose: () => void }) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const cartItems = useCart();
  const [justAdded, setJustAdded] = useState<number | null>(null);

  useEffect(() => {
    dialogRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [onClose]);

  // 할인율 큰 순, 품절은 맨 뒤
  const list = [...deals].sort((a, b) => Number(a.is_sold_out) - Number(b.is_sold_out) || b.discount_rate - a.discount_rate || a.id - b.id);
  const maxRate = Math.max(0, ...deals.map((d) => d.discount_rate));
  const qtyInCart = (id: number) => cartItems.find((i) => i.id === id)?.qty ?? 0;
  const dealIds = new Set(deals.map((d) => d.id));
  const dealCount = cartItems.filter((i) => dealIds.has(i.id)).reduce((s, i) => s + i.qty, 0);

  function add(m: ShopMenu) {
    cart.add(toCartItem(m));
    setJustAdded(m.id);
    setTimeout(() => setJustAdded((v) => (v === m.id ? null : v)), 1200);
  }

  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-black/50 sm:items-center" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="deal-title"
        className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl bg-white outline-none sm:rounded-3xl"
      >
        <div className="flex items-start justify-between gap-3 bg-gradient-to-r from-rose-600 to-orange-500 p-6 text-white">
          <div>
            <h3 id="deal-title" className="text-2xl font-extrabold">🔥 오늘의 할인 반찬</h3>
            <p className="mt-1 text-sm text-white/90">
              {list.length}가지 반찬{maxRate > 0 && ` · 최대 ${maxRate}% 할인`} · 오늘의 할인 반찬을 한눈에 확인하고 바로 담아보세요!
            </p>
          </div>
          <button type="button" onClick={onClose} className="rounded-full px-2 text-3xl leading-none text-white/80 hover:text-white" aria-label="닫기">×</button>
        </div>

        {list.length === 0 ? (
          <p className="p-12 text-center text-sub">지금은 할인 중인 반찬이 없어요.</p>
        ) : (
          <ul className="flex-1 divide-y divide-line overflow-y-auto">
            {list.map((m) => {
              const inCart = qtyInCart(m.id);
              const added = justAdded === m.id;
              return (
                <li key={m.id} className={`flex items-center gap-4 p-4 sm:px-6 ${m.is_sold_out ? "opacity-50" : ""}`}>
                  <Link href={`/menus/${m.id}`} className="relative h-20 w-20 shrink-0 overflow-hidden rounded-2xl bg-[#FFE9D2] sm:h-24 sm:w-24">
                    {m.image_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={m.image_url} alt={m.name} className="h-full w-full object-cover" />
                    ) : (
                      <span className="flex h-full items-center justify-center text-3xl">🍱</span>
                    )}
                    <span className="absolute left-1.5 top-1.5 rounded-full bg-rose-600 px-1.5 py-0.5 text-[11px] font-extrabold text-white">-{m.discount_rate}%</span>
                  </Link>
                  <div className="min-w-0 flex-1 space-y-1">
                    <Link href={`/menus/${m.id}`} className="block font-bold text-ink hover:text-brand">{m.name}</Link>
                    <p className="text-xs text-sub">{m.category}</p>
                    <Price price={m.price} sale={m.sale_price} rate={m.discount_rate} size="sm" />
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1">
                    {m.is_sold_out ? (
                      <span className="rounded-xl bg-gray-200 px-4 py-2.5 text-sm font-bold text-gray-500">품절</span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => add(m)}
                        className={`rounded-xl px-4 py-2.5 text-sm font-bold text-white transition ${added ? "bg-green-600" : "bg-rose-600 hover:bg-rose-700"}`}
                      >
                        {added ? "✓ 담았어요" : "🛒 장바구니 담기"}
                      </button>
                    )}
                    {inCart > 0 && <span className="text-[11px] font-semibold text-sub">장바구니에 {inCart}개</span>}
                  </div>
                </li>
              );
            })}
          </ul>
        )}

        <div className="flex items-center justify-between gap-3 border-t border-line bg-white p-4 sm:px-6">
          <span className="text-sm text-sub">{dealCount > 0 ? <>할인 반찬 <b className="text-ink">{dealCount}개</b> 담았어요</> : "담고 싶은 반찬을 눌러 주세요"}</span>
          <div className="flex gap-2">
            <button type="button" onClick={onClose} className="rounded-xl border border-line px-4 py-2.5 text-sm font-bold text-ink">계속 둘러보기</button>
            <Link href="/cart" className="rounded-xl bg-ink px-4 py-2.5 text-sm font-bold text-white">장바구니 보기 →</Link>
          </div>
        </div>
      </div>
    </div>
  );
}
