import Link from "next/link";
import { getOrderMap, isMapPeriod, MAP_PERIODS, type MapDeliveryFilter, type MapPeriod } from "@/lib/order-map";
import SubNav from "../SubNav";
import OrderMap from "./OrderMap";

const won = (n: number) => `${n.toLocaleString()}원`;

export default async function OrderMapPage({ searchParams }: PageProps<"/admin/analytics/map">) {
  const sp = await searchParams;
  const period: MapPeriod = isMapPeriod(sp.period) ? sp.period : "weekly";
  const delivery: MapDeliveryFilter = sp.delivery === "dawn" ? "dawn" : "all";
  const data = await getOrderMap(period, delivery);
  // 지도 스크립트용 Client ID 는 원래 브라우저에 공개되는 값 (Client Secret 은 절대 전달하지 않음)
  const clientId = process.env.NEXT_PUBLIC_NAVER_MAPS_CLIENT_ID || process.env.NAVER_MAPS_CLIENT_ID || null;
  const href = (p: MapPeriod, d: MapDeliveryFilter) => `/admin/analytics/map?period=${p}${d === "dawn" ? "&delivery=dawn" : ""}`;
  const t = data.totals;

  return (
    <div className="space-y-6">
      <SubNav active="map" />
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-ink">🗺️ 아파트·상권별 주문 현황</h1>
          <p className="mt-1 text-sm text-sub">
            {data.range.from ? `${data.range.from} ~ ${data.range.to}` : `전체 기간 ~ ${data.range.to}`} · 결제 완료 주문 · 같은 아파트 단지(없으면 같은 도로명 주소)끼리 묶어요
          </p>
        </div>
      </div>

      {/* 필터: 기간 + 배송 유형 */}
      <div className="flex flex-wrap items-center gap-3">
        <nav className="flex flex-wrap rounded-xl bg-white p-1 shadow-card" aria-label="기간">
          {(Object.keys(MAP_PERIODS) as MapPeriod[]).map((p) => (
            <Link
              key={p}
              href={href(p, delivery)}
              aria-current={p === period ? "page" : undefined}
              className={`rounded-lg px-4 py-2 text-sm font-bold ${p === period ? "bg-ink text-white" : "text-sub hover:text-ink"}`}
            >
              {MAP_PERIODS[p]}
            </Link>
          ))}
        </nav>
        <nav className="flex rounded-xl bg-white p-1 shadow-card" aria-label="배송 유형">
          {(
            [
              ["all", "전체"],
              ["dawn", "🌙 새벽배송만 보기"],
            ] as const
          ).map(([d, label]) => (
            <Link
              key={d}
              href={href(period, d)}
              aria-current={d === delivery ? "page" : undefined}
              className={`rounded-lg px-4 py-2 text-sm font-bold ${d === delivery ? "bg-indigo-600 text-white" : "text-sub hover:text-ink"}`}
            >
              {label}
            </Link>
          ))}
        </nav>
      </div>

      {/* 요약 숫자 */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        {[
          ["주문 위치", `${t.locations}곳`],
          ["총 주문", `${t.orders}건`],
          ["🌙 새벽배송", `${t.dawn}건`],
          ["⏰ 지정 · ⚡ 즉시", `${t.scheduled}건 · ${t.express}건`],
          ["매출", won(t.revenue)],
        ].map(([k, v]) => (
          <div key={k} className="rounded-2xl bg-white px-4 py-3 shadow-card">
            <p className="text-xs font-semibold text-sub">{k}</p>
            <p className="text-lg font-extrabold text-ink">{v}</p>
          </div>
        ))}
      </div>

      <OrderMap locations={data.locations} center={data.center} clientId={clientId} />
    </div>
  );
}
