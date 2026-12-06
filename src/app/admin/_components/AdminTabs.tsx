"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

type Props = { tomorrowOrders: number; pendingMileage: number };

export default function AdminTabs({ tomorrowOrders, pendingMileage }: Props) {
  const pathname = usePathname();
  const tabs = [
    { href: "/admin/design", label: "1. 가게 디자인·문구 설정", icon: "🎨" },
    { href: "/admin/menus", label: "2. 반찬 메뉴·AI 자동등록", icon: "🍱" },
    { href: "/admin/orders", label: "3. 새벽배송 주문 관리", icon: "🚚", badge: tomorrowOrders },
    { href: "/admin/members", label: "4. 마일리지·회원 관리", icon: "💰", badge: pendingMileage },
    { href: "/admin/reviews", label: "5. 반찬 후기 관리", icon: "⭐" },
    { href: "/admin/analytics", label: "6. 고객·주문 분석", icon: "📊" },
  ];

  return (
    <nav className="border-b border-line bg-white">
      <div className="mx-auto flex max-w-6xl gap-1 overflow-x-auto px-4">
        {tabs.map((t) => {
          const active = pathname.startsWith(t.href);
          return (
            <Link
              key={t.href}
              href={t.href}
              aria-current={active ? "page" : undefined}
              className={`relative flex shrink-0 items-center gap-2 border-b-4 px-5 py-4 text-[15px] font-bold transition ${
                active ? "border-brand text-brand" : "border-transparent text-sub hover:text-ink"
              }`}
            >
              <span className="text-lg">{t.icon}</span>
              {t.label}
              {!!t.badge && (
                <span className="rounded-full bg-brand px-2 py-0.5 text-xs text-white">{t.badge}</span>
              )}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
