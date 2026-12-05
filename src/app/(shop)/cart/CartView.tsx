"use client";

import Link from "next/link";
import { cart, useCart, useCartReady, type CartItem } from "@/lib/cart-store";
import { Price } from "../_components/MenuBadges";

export type LivePrice = { id: number; price: number; sale_price: number; discount_rate: number; is_sold_out: boolean };

/** 장바구니 줄의 현재 가격 (DB 최신값 우선, 없으면 담을 때 값) */
export function linePrice(i: CartItem, live?: LivePrice) {
  return {
    list: live?.price ?? i.list_price ?? i.price,
    unit: live?.sale_price ?? i.price,
    rate: live?.discount_rate ?? i.discount_rate ?? 0,
    soldOut: live ? live.is_sold_out : false,
    gone: !live,
  };
}

export function QtyStepper({ id, qty }: { id: number; qty: number }) {
  return (
    <div className="flex items-center overflow-hidden rounded-full border border-line">
      <button onClick={() => cart.setQty(id, qty - 1)} className="px-3 py-1.5 text-lg hover:bg-gray-bg" aria-label="하나 빼기">−</button>
      <span className="w-8 text-center font-bold">{qty}</span>
      <button onClick={() => cart.setQty(id, qty + 1)} className="px-3 py-1.5 text-lg hover:bg-gray-bg" aria-label="하나 더">+</button>
    </div>
  );
}

export default function CartView({ prices }: { prices: LivePrice[] }) {
  const items = useCart();
  const ready = useCartReady();
  const byId = new Map(prices.map((p) => [p.id, p]));
  const lines = items.map((i) => ({ ...i, p: linePrice(i, byId.get(i.id)) }));
  const ok = lines.filter((l) => !l.p.soldOut && !l.p.gone);
  const total = ok.reduce((s, l) => s + l.p.unit * l.qty, 0);
  const listTotal = ok.reduce((s, l) => s + l.p.list * l.qty, 0);

  if (!ready) return <div className="h-64 animate-pulse rounded-3xl bg-[#FFFBF5]" aria-label="장바구니 불러오는 중" />;
  if (items.length === 0) {
    return (
      <div className="rounded-3xl bg-[#FFFBF5] py-20 text-center">
        <p className="text-5xl">🥢</p>
        <p className="mt-4 text-lg font-bold text-ink">장바구니가 비어 있어요</p>
        <Link href="/#menu" className="mt-6 inline-block rounded-full bg-brand px-6 py-3 font-bold text-white">반찬 고르러 가기</Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <ul className="divide-y divide-line rounded-3xl border border-line bg-white">
        {lines.map((i) => (
          <li key={i.id} className={`flex items-center gap-4 p-4 ${i.p.soldOut || i.p.gone ? "opacity-50" : ""}`}>
            <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-[#FFE9D2] text-2xl">
              {i.image_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={i.image_url} alt="" className="h-full w-full object-cover" />
              ) : (
                "🍱"
              )}
            </div>
            <div className="min-w-0 flex-1">
              <Link href={`/menus/${i.id}`} className="font-bold text-ink hover:text-brand">{i.name}</Link>
              {i.p.gone || i.p.soldOut ? (
                <p className="text-sm font-bold text-red-500">{i.p.gone ? "판매가 끝났어요" : "오늘은 품절이에요"}</p>
              ) : (
                <div className="mt-0.5"><Price price={i.p.list} sale={i.p.unit} rate={i.p.rate} size="sm" /></div>
              )}
            </div>
            <QtyStepper id={i.id} qty={i.qty} />
            <p className="w-24 text-right font-extrabold text-ink">
              {i.p.rate > 0 && <s className="block text-xs font-normal text-gray-400">{(i.p.list * i.qty).toLocaleString()}원</s>}
              {(i.p.unit * i.qty).toLocaleString()}원
            </p>
            <button onClick={() => cart.remove(i.id)} className="text-gray-400 hover:text-red-500" aria-label="삭제">✕</button>
          </li>
        ))}
      </ul>

      <div className="space-y-2 rounded-3xl bg-[#FFF4EC] p-6">
        {listTotal > total && (
          <>
            <p className="flex justify-between text-sm"><span className="text-sub">정가 합계</span><s className="text-gray-400">{listTotal.toLocaleString()}원</s></p>
            <p className="flex justify-between text-sm font-bold text-rose-600"><span>🔥 할인</span><span>-{(listTotal - total).toLocaleString()}원</span></p>
          </>
        )}
        <p className="flex items-center justify-between">
          <span className="font-bold text-ink">총 결제 예정 금액 <span className="text-xs font-normal text-sub">(새벽배송비 무료)</span></span>
          <span className="text-2xl font-extrabold text-brand">{total.toLocaleString()}원</span>
        </p>
      </div>

      <div className="flex gap-3">
        <Link href="/#menu" className="flex-1 rounded-2xl border border-line py-4 text-center font-bold text-ink">더 담기</Link>
        <Link href="/checkout" className="flex-[2] rounded-2xl bg-brand py-4 text-center text-lg font-extrabold text-white hover:bg-brand-hover">
          주문하기 →
        </Link>
      </div>
    </div>
  );
}
