/** NEW / BEST / 최다 판매 배지 + 할인 가격 표시 (서버·클라이언트 컴포넌트 어디서나 사용) */

export const BADGE_STYLE = {
  is_new: "bg-emerald-500 text-white",
  is_best: "bg-gradient-to-r from-amber-400 to-orange-500 text-white",
  is_top_seller: "bg-gradient-to-r from-rose-500 to-pink-600 text-white",
} as const;

type BadgeInput = { is_new: boolean; is_best: boolean; top_seller: boolean };

export function MenuBadges({ m, size = "sm" }: { m: BadgeInput; size?: "sm" | "lg" }) {
  const list = [
    m.is_new && { key: "is_new" as const, label: "NEW" },
    m.is_best && { key: "is_best" as const, label: "BEST" },
    m.top_seller && { key: "is_top_seller" as const, label: "👑 최다 판매" },
  ].filter(Boolean) as { key: keyof typeof BADGE_STYLE; label: string }[];
  if (!list.length) return null;
  const cls = size === "lg" ? "px-3 py-1.5 text-sm" : "px-2 py-1 text-[11px]";
  return (
    <div className="pointer-events-none absolute left-3 top-3 z-[1] flex flex-col items-start gap-1.5">
      {list.map((b) => (
        <span key={b.key} className={`rounded-lg font-extrabold leading-none tracking-wide shadow-md ring-1 ring-white/40 ${cls} ${BADGE_STYLE[b.key]}`}>
          {b.label}
        </span>
      ))}
    </div>
  );
}

/**
 * 가격 표시. 할인 중이면: ~~정가~~ (회색 취소선) + 할인율% (빨강) + 할인가 (굵게)
 */
export function Price({
  price,
  sale,
  rate,
  size = "md",
  unit = "원",
}: {
  price: number;
  sale: number;
  rate: number;
  size?: "sm" | "md" | "lg";
  unit?: string;
}) {
  const big = { sm: "text-sm", md: "text-xl", lg: "text-3xl" }[size];
  const small = { sm: "text-[11px]", md: "text-xs", lg: "text-base" }[size];
  if (!rate || sale >= price) {
    return (
      <span className={`font-extrabold text-ink ${big}`}>
        {price.toLocaleString()}
        <span className={small}>{unit}</span>
      </span>
    );
  }
  return (
    <span className="inline-flex flex-col leading-tight">
      <s className={`text-gray-400 ${small}`} aria-label={`정가 ${price.toLocaleString()}${unit}`}>
        {price.toLocaleString()}
        {unit}
      </s>
      <span className={`font-extrabold ${big}`}>
        <span className="mr-1.5 text-rose-600">{rate}%</span>
        <span className="text-ink">
          {sale.toLocaleString()}
          <span className={small}>{unit}</span>
        </span>
      </span>
    </span>
  );
}
