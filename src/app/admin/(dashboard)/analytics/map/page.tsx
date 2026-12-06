import { getOrderMap, isMapPeriod, MAP_PERIODS, type MapDeliveryFilter, type MapPeriod } from "@/lib/order-map";
import SubNav from "../SubNav";
import OrderMap from "./OrderMap";

export default async function OrderMapPage({ searchParams }: PageProps<"/admin/analytics/map">) {
  const sp = await searchParams;
  const period: MapPeriod = isMapPeriod(sp.period) ? sp.period : "weekly";
  const delivery: MapDeliveryFilter = sp.delivery === "dawn" ? "dawn" : "all";
  const data = await getOrderMap(period, delivery);
  // 지도 스크립트용 Client ID 는 원래 브라우저에 공개되는 값 (Client Secret 은 절대 전달하지 않음)
  const clientId = process.env.NEXT_PUBLIC_NAVER_MAPS_CLIENT_ID || process.env.NAVER_MAPS_CLIENT_ID || null;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SubNav active="map" />
        <p className="text-xs text-sub">
          {data.range.from ? `${data.range.from} ~ ${data.range.to}` : `전체 기간 ~ ${data.range.to}`} · 결제 완료 주문 · 아파트 단지(동·호수 제외)별로 묶어요
        </p>
      </div>
      <OrderMap data={data} periods={MAP_PERIODS} clientId={clientId} />
    </div>
  );
}
