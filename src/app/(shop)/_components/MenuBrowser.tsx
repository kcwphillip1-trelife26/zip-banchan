"use client";

import Link from "next/link";
import { useState } from "react";
import { cart } from "@/lib/cart-store";
import DealPicker from "./DealPicker";
import { toCartItem, type DealBanner, type ShopMenu } from "./shop-menu";
import { MenuBadges, Price } from "./MenuBadges";
import { SPICE_LABELS, type CategoryOption } from "@/lib/menu-constants";

export type { ShopMenu };

const DEAL = "🔥 오늘의 할인";

/** ★ 4.9 (12) */
export function RatingBadge({ avg, count, className = "" }: { avg: number | null; count: number; className?: string }) {
  if (!count || avg == null) return <span className={`text-[12px] text-gray-400 ${className}`}>아직 후기가 없어요</span>;
  return (
    <span className={`text-[13px] font-bold text-ink ${className}`} aria-label={`평균 별점 ${avg.toFixed(1)}점, 후기 ${count}개`}>
      <span className="text-amber-400">★</span> {avg.toFixed(1)} <span className="font-normal text-sub">({count.toLocaleString()})</span>
    </span>
  );
}

const SPICE_STYLE = ["bg-green-100 text-green-800", "bg-amber-100 text-amber-800", "bg-orange-100 text-orange-800", "bg-red-100 text-red-700"];

function AddButton({ m }: { m: ShopMenu }) {
  const [added, setAdded] = useState(false);
  if (m.is_sold_out) {
    return <button disabled className="w-full rounded-xl bg-gray-200 py-2.5 text-sm font-bold text-gray-500">오늘은 품절이에요</button>;
  }
  return (
    <button
      onClick={() => {
        cart.add(toCartItem(m));
        setAdded(true);
        setTimeout(() => setAdded(false), 1200);
      }}
      className={`w-full rounded-xl py-2.5 text-sm font-bold transition ${
        added ? "bg-green-600 text-white" : "bg-brand text-white hover:bg-brand-hover"
      }`}
    >
      {added ? "✓ 담았어요" : "🛒 장바구니 담기"}
    </button>
  );
}

function MenuCard({ m, emoji }: { m: ShopMenu; emoji: string }) {
  return (
    <article className="group relative flex flex-col overflow-hidden rounded-3xl border border-[#F3E4D3] bg-[#FFFBF5] shadow-[0_6px_20px_rgba(160,100,40,0.08)] transition hover:-translate-y-1 hover:shadow-[0_12px_28px_rgba(160,100,40,0.14)]">
      <div className="relative aspect-[4/3] overflow-hidden bg-gradient-to-br from-[#FFE9D2] to-[#FFD3A8]">
        {m.image_url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={m.image_url} alt={m.name} className="h-full w-full object-cover transition duration-500 group-hover:scale-105" />
        ) : (
          <div className="flex h-full items-center justify-center text-6xl">{emoji}</div>
        )}
        <MenuBadges m={m} />
        {m.discount_rate > 0 && !m.is_sold_out && (
          <span className="absolute right-3 top-3 z-[1] rounded-full bg-rose-600 px-2.5 py-1 text-xs font-extrabold text-white shadow-md">
            -{m.discount_rate}%
          </span>
        )}
        {m.category === "오늘의 갓 만든 반찬" && (
          <span className="absolute bottom-3 left-3 rounded-full bg-white/95 px-2.5 py-1 text-[11px] font-extrabold text-brand shadow">
            🔥 오늘 새벽 막 조리
          </span>
        )}
        {m.is_sold_out && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/55 text-lg font-extrabold text-white">품절</div>
        )}
      </div>
      <div className="flex flex-1 flex-col gap-2 p-4">
        <p className="text-xs font-semibold text-[#B07A45]">{m.category}</p>
        <h3 className="text-[17px] font-extrabold leading-snug text-ink">
          {/* 카드 전체를 덮는 링크 → 사진·제목 어디를 눌러도 상세 페이지로 (담기 버튼은 위에 올라와 있어 따로 동작) */}
          <Link href={`/menus/${m.id}`} className="after:absolute after:inset-0 after:z-0 after:content-[''] hover:text-brand">
            {m.name}
          </Link>
        </h3>
        <RatingBadge avg={m.rating_avg} count={m.review_count} />
        <div className="flex flex-wrap gap-1.5">
          <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${SPICE_STYLE[m.spice_level]}`}>
            {m.spice_level === 0 ? "😊" : "🌶️".repeat(m.spice_level)} {SPICE_LABELS[m.spice_level]}
          </span>
          <span className="rounded-full bg-sky-100 px-2 py-0.5 text-[11px] font-bold text-sky-800">❄️ 냉장 {m.shelf_life_days}일</span>
        </div>
        <p className="line-clamp-2 text-[13px] leading-relaxed text-sub">{m.description}</p>
        {m.tags.length > 0 && <p className="text-[12px] text-[#B07A45]">{m.tags.slice(0, 3).map((t) => `#${t}`).join(" ")}</p>}
        {m.allergens.length > 0 && <p className="text-[11px] text-gray-400">알레르기: {m.allergens.join(", ")}</p>}
        <div className="relative z-10 mt-auto space-y-2 pt-2">
          <Price price={m.price} sale={m.sale_price} rate={m.discount_rate} />
          <AddButton m={m} />
        </div>
      </div>
    </article>
  );
}

export default function MenuBrowser({
  menus,
  categories,
  initialCat,
  title,
  subtitle,
  deal,
}: {
  menus: ShopMenu[];
  categories: CategoryOption[];
  initialCat: string;
  title: string;
  subtitle: string;
  deal: DealBanner;
}) {
  const deals = menus.filter((m) => m.discount_rate > 0);
  const [cat, setCat] = useState<string>(
    categories.some((c) => c.name === initialCat) || (initialCat === "할인" && deals.length) ? (initialCat === "할인" ? DEAL : initialCat) : "전체"
  );
  const [pickerOpen, setPickerOpen] = useState(false);
  const [q, setQ] = useState("");
  const emojiOf = new Map(categories.map((c) => [c.name, c.emoji]));

  const filtered = menus.filter(
    (m) =>
      (cat === "전체" || m.category === cat || (cat === DEAL && m.discount_rate > 0)) &&
      (!q.trim() || `${m.name} ${m.ingredients} ${m.tags.join(" ")}`.includes(q.trim()))
  );

  return (
    <section id="menu" className="mx-auto max-w-[1100px] scroll-mt-24 px-5">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-extrabold text-ink">{title}</h2>
          {subtitle && <p className="mt-1 text-sub">{subtitle}</p>}
        </div>
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="🔍 어떤 반찬을 찾으세요?"
          className="w-full rounded-full border border-line px-5 py-2.5 outline-none focus:border-brand sm:w-72"
        />
      </div>

      {/* 오늘의 할인 배너 (할인 반찬이 있을 때만) */}
      {deal.enabled && deals.length > 0 && (
        <button
          type="button"
          onClick={() => setPickerOpen(true)}
          className="group mb-6 flex w-full flex-col items-start justify-between gap-4 overflow-hidden rounded-3xl bg-gradient-to-r from-rose-600 via-red-500 to-orange-400 p-6 text-left text-white shadow-[0_12px_30px_rgba(225,29,72,0.3)] transition hover:-translate-y-0.5 sm:flex-row sm:items-center"
        >
          <div>
            <p className="text-2xl font-extrabold">{deal.title}</p>
            {deal.subtitle && <p className="mt-1 text-white/90">{deal.subtitle}</p>}
            <p className="mt-2 text-sm font-bold text-white/90">
              지금 {deals.filter((d) => !d.is_sold_out).length}가지 반찬 최대 {Math.max(...deals.map((d) => d.discount_rate))}% 할인 중
            </p>
          </div>
          <span className="shrink-0 rounded-full bg-white px-6 py-3 font-extrabold text-rose-600 shadow-lg transition group-hover:scale-105">
            {deal.button} →
          </span>
        </button>
      )}
      {pickerOpen && <DealPicker deals={deals} onClose={() => setPickerOpen(false)} />}

      {/* 세부 카테고리 탭 (관리자 카테고리 관리 순서 그대로) */}
      <div role="tablist" aria-label="반찬 종류" className="mb-8 flex gap-2 overflow-x-auto pb-1">
        {[{ name: "전체", emoji: "" }, ...(deals.length ? [{ name: DEAL, emoji: "" }] : []), ...categories].map((c) => {
          const n =
            c.name === "전체" ? menus.length : c.name === DEAL ? deals.length : menus.filter((m) => m.category === c.name).length;
          const active = cat === c.name;
          return (
            <button
              key={c.name}
              role="tab"
              aria-selected={active}
              onClick={() => setCat(c.name)}
              className={`shrink-0 rounded-full border px-5 py-2.5 text-[15px] font-bold transition ${
                c.name === DEAL
                  ? active
                    ? "border-rose-600 bg-rose-600 text-white shadow-md"
                    : "border-rose-300 bg-rose-50 text-rose-600 hover:border-rose-500"
                  : active
                    ? "border-brand bg-brand text-white shadow-md"
                    : "border-line bg-white text-ink hover:border-brand hover:text-brand"
              }`}
            >
              {c.emoji && <span className="mr-1">{c.emoji}</span>}
              {c.name} <span className={`ml-0.5 text-xs ${active ? "text-white/80" : "text-sub"}`}>{n}</span>
            </button>
          );
        })}
      </div>

      {filtered.length === 0 ? (
        <p className="rounded-3xl bg-[#FFFBF5] py-16 text-center text-sub">
          {menus.length === 0
            ? "곧 맛있는 반찬이 올라와요!"
            : q.trim()
              ? "찾으시는 반찬이 없어요. 다른 이름으로 검색해 보세요."
              : `'${cat}' 반찬을 준비하고 있어요. 곧 만나요!`}
        </p>
      ) : (
        <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4 lg:gap-5">
          {filtered.map((m) => (
            <MenuCard key={m.id} m={m} emoji={emojiOf.get(m.category) ?? "🍱"} />
          ))}
        </div>
      )}
    </section>
  );
}
