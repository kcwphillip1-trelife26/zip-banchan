import Link from "next/link";

/** 고객·주문 분석 탭 안의 하위 메뉴 */
export default function SubNav({ active }: { active: "summary" | "map" }) {
  const items = [
    { key: "summary", href: "/admin/analytics", label: "📊 분석 요약" },
    { key: "map", href: "/admin/analytics/map", label: "🗺️ 아파트·상권별 주문 지도" },
  ] as const;
  return (
    <nav className="flex gap-2" aria-label="분석 메뉴">
      {items.map((i) => (
        <Link
          key={i.key}
          href={i.href}
          aria-current={active === i.key ? "page" : undefined}
          className={`rounded-full px-4 py-2 text-sm font-bold ${active === i.key ? "bg-brand text-white shadow" : "bg-white text-sub shadow-card hover:text-ink"}`}
        >
          {i.label}
        </Link>
      ))}
    </nav>
  );
}
