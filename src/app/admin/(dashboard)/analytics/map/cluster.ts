import type { MapLocation } from "@/lib/order-map";

/** 새벽배송이 절반 이상인 단지 (그린 마커) */
export const isDawnHeavy = (l: { dawn: number; orders: number }) => l.dawn * 2 >= l.orders;

export type Cluster = { area: string; lat: number; lng: number; orders: number; dawn: number; revenue: number; count: number };

/**
 * 지도를 축소했을 때 쓰는 구·동 합계 마커.
 * 위치 = 그 동 단지들의 주문 수 가중 평균 (위치 추정 단지는 중심 계산에서 제외, 전부 추정이면 그대로 사용)
 */
export function buildClusters(locations: MapLocation[]): Cluster[] {
  const m = new Map<string, MapLocation[]>();
  for (const l of locations) m.set(l.area, [...(m.get(l.area) ?? []), l]);
  return [...m.entries()].map(([area, ls]) => {
    const pts = ls.some((l) => l.geocoded) ? ls.filter((l) => l.geocoded) : ls;
    const w = pts.reduce((s, l) => s + l.orders, 0) || 1;
    return {
      area,
      lat: pts.reduce((s, l) => s + l.lat * l.orders, 0) / w,
      lng: pts.reduce((s, l) => s + l.lng * l.orders, 0) / w,
      orders: ls.reduce((s, l) => s + l.orders, 0),
      dawn: ls.reduce((s, l) => s + l.dawn, 0),
      revenue: ls.reduce((s, l) => s + l.revenue, 0),
      count: ls.length,
    };
  });
}
