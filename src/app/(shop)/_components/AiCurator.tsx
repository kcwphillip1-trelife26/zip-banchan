"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { cart } from "@/lib/cart-store";
import { SPICE_LABELS, type CategoryOption } from "@/lib/menu-constants";

type Result = {
  message: string;
  total: number;
  conditions: string[];
  items: {
    id: number;
    name: string;
    category: string;
    price: number; // 할인가
    list_price: number;
    discount_rate: number;
    qty: number;
    reason: string;
    spice_level: number;
    shelf_life_days: number;
    image_url: string | null;
    rating_avg: number | null;
    review_count: number;
  }[];
};

/** 결제 집중 화면 (주문서·결제 결과) — 떠 있는 버튼·설치 안내를 띄우지 않음 */
export const isPaymentPath = (p: string | null) => !!p && /^\/(checkout|payment)(\/|$)/.test(p);

const EXAMPLES = [
  "아이랑 먹을 안 매운 국물 반찬이랑 밑반찬 15,000원 이하로 추천해 줘",
  "새우 알레르기 빼고 3일치 반찬 추천해 줘",
  "남편 도시락 반찬 2만원 안으로 골라줘",
];

/** 화면 오른쪽 아래 'AI 반찬 골라담기' 버튼 + 대화 패널 */
export default function AiCurator({ categories }: { categories: CategoryOption[] }) {
  const emojiOf = new Map(categories.map((c) => [c.name, c.emoji]));
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<Result | null>(null);
  const [added, setAdded] = useState(false);
  const pathname = usePathname();

  async function ask(question: string) {
    if (!question.trim() || busy) return;
    setQ(question);
    setBusy(true);
    setError("");
    setResult(null);
    setAdded(false);
    try {
      const res = await fetch("/api/ai/recommend", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error);
      setResult(d);
    } catch (e) {
      setError(e instanceof Error ? e.message : "추천을 불러오지 못했어요.");
    } finally {
      setBusy(false);
    }
  }

  // 주문·결제 화면에서는 떠 있는 버튼이 결제하기 버튼을 가리지 않도록 숨김
  if (isPaymentPath(pathname)) return null;

  return (
    <>
      <button
        onClick={() => setOpen((o) => !o)}
        className="fixed bottom-[calc(1.5rem+var(--install-bar-h,0px))] right-6 z-50 flex items-center gap-2 rounded-full bg-gradient-to-r from-violet-600 to-brand px-6 py-4 text-[15px] font-extrabold text-white shadow-2xl transition hover:scale-105"
        aria-expanded={open}
      >
        {open ? "✕ 닫기" : "✨ AI 반찬 골라담기"}
      </button>

      {open && (
        <div className="fixed bottom-[calc(6rem+var(--install-bar-h,0px))] right-4 z-50 flex max-h-[75vh] w-[min(420px,calc(100vw-2rem))] flex-col overflow-hidden rounded-3xl bg-white shadow-2xl ring-1 ring-black/5">
          <div className="bg-gradient-to-r from-violet-600 to-brand px-5 py-4 text-white">
            <p className="text-lg font-extrabold">✨ AI 반찬 큐레이터</p>
            <p className="text-xs text-white/85">예산·알레르기·맵기·며칠치까지 말씀해 주시면 딱 맞게 골라 드려요.</p>
          </div>

          <div className="flex-1 space-y-4 overflow-y-auto p-5">
            {!result && !busy && (
              <div className="space-y-2">
                <p className="text-xs font-bold text-sub">이렇게 물어보세요</p>
                {EXAMPLES.map((ex) => (
                  <button key={ex} onClick={() => ask(ex)} className="block w-full rounded-xl bg-[#FFF4EC] px-4 py-2.5 text-left text-sm text-ink hover:bg-[#FFE6D4]">
                    💬 {ex}
                  </button>
                ))}
              </div>
            )}

            {busy && (
              <div className="py-10 text-center text-sm text-sub">
                <div className="mb-2 animate-bounce text-3xl">🧑‍🍳</div>
                조건에 맞는 반찬을 찾고 조합하는 중이에요...
              </div>
            )}
            {error && <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-600">⚠️ {error}</p>}

            {result && (
              <div className="space-y-3">
                {result.conditions.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {result.conditions.map((c) => (
                      <span key={c} className="rounded-full bg-violet-100 px-2.5 py-1 text-[11px] font-bold text-violet-800">✓ {c}</span>
                    ))}
                  </div>
                )}
                <p className="rounded-2xl bg-[#FFF4EC] px-4 py-3 text-sm leading-relaxed text-ink">🧑‍🍳 {result.message}</p>
                <ul className="space-y-2">
                  {result.items.map((it) => (
                    <li key={it.id} className="flex gap-3 rounded-2xl border border-line p-3">
                      <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-[#FFE9D2] text-2xl">
                        {it.image_url ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={it.image_url} alt="" className="h-full w-full object-cover" />
                        ) : (
                          emojiOf.get(it.category) ?? "🍱"
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="flex justify-between gap-2 text-sm font-bold text-ink">
                          <span>{it.name}{it.qty > 1 && ` ×${it.qty}`}</span>
                          <span className="shrink-0 text-right">
                            {it.discount_rate > 0 && (
                              <span className="mr-1 text-xs font-normal">
                                <s className="text-gray-400">{(it.list_price * it.qty).toLocaleString()}</s>{" "}
                                <span className="font-bold text-rose-600">{it.discount_rate}%</span>
                              </span>
                            )}
                            {(it.price * it.qty).toLocaleString()}원
                          </span>
                        </p>
                        <p className="text-[11px] text-sub">
                          {it.category} · {SPICE_LABELS[it.spice_level]} · 냉장 {it.shelf_life_days}일
                          {it.review_count > 0 && it.rating_avg != null && (
                            <> · <b className="text-ink"><span className="text-amber-400">★</span> {it.rating_avg.toFixed(1)}</b> ({it.review_count})</>
                          )}
                        </p>
                        <p className="mt-0.5 text-xs text-ink/80">{it.reason}</p>
                      </div>
                    </li>
                  ))}
                </ul>
                {result.items.length > 0 && (
                  <>
                    <p className="flex justify-between border-t border-line pt-3 font-extrabold text-ink">
                      <span>합계</span>
                      <span className="text-brand">{result.total.toLocaleString()}원</span>
                    </p>
                    {added ? (
                      <Link href="/cart" className="block w-full rounded-xl bg-green-600 py-3.5 text-center font-extrabold text-white">
                        ✓ 담았어요! 장바구니 보러 가기 →
                      </Link>
                    ) : (
                      <button
                        onClick={() => {
                          cart.addMany(result.items.map((i) => ({ id: i.id, name: i.name, price: i.price, list_price: i.list_price, discount_rate: i.discount_rate, image_url: i.image_url, qty: i.qty })));
                          setAdded(true);
                        }}
                        className="w-full rounded-xl bg-brand py-3.5 font-extrabold text-white hover:bg-brand-hover"
                      >
                        🛒 추천 반찬 한 번에 장바구니 담기
                      </button>
                    )}
                  </>
                )}
              </div>
            )}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              ask(q);
            }}
            className="flex gap-2 border-t border-line p-3"
          >
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              maxLength={200}
              placeholder="예) 아이랑 먹을 안 매운 반찬 2만원 이하"
              className="min-w-0 flex-1 rounded-xl border border-line px-3 py-2.5 text-sm outline-none focus:border-violet-500"
            />
            <button disabled={busy || !q.trim()} className="rounded-xl bg-violet-600 px-4 font-bold text-white disabled:opacity-40">
              추천
            </button>
          </form>
        </div>
      )}
    </>
  );
}
