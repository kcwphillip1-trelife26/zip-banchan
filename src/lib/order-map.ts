import "server-only";

/**
 * 아파트·상권별 주문 현황 지도 데이터 (관리자 전용)
 * - 결제 완료 이후 주문만 (결제 대기·취소 제외), 한국 시간 기준 기간
 * - 같은 아파트 단지(주소 괄호 안 건물명)끼리, 없으면 같은 도로명 주소끼리 묶음
 */
import { sql } from "./db";
import type { DeliveryType } from "./delivery";
import { DEFAULT_CENTER, addressKey, geocodeMany } from "./geocode";

export const MAP_PERIODS = { daily: "오늘 (일간)", weekly: "최근 7일 (주간)", monthly: "이번 달 (월간)", all: "전체" } as const;
export type MapPeriod = keyof typeof MAP_PERIODS;
export const isMapPeriod = (v: unknown): v is MapPeriod => typeof v === "string" && v in MAP_PERIODS;
export type MapDeliveryFilter = "all" | "dawn";

export type MapLocation = {
  key: string;
  label: string; // 마커·목록 이름 (예: 방학동 신동아아파트)
  address: string; // 대표 주소
  area: string; // 구 동
  lat: number;
  lng: number;
  geocoded: boolean; // false = 좌표를 못 찾아 방학역 근처로 대체
  orders: number;
  dawn: number;
  scheduled: number;
  express: number;
  revenue: number;
  recentMenus: string[];
  lastOrderAt: string; // "MM/DD HH:MM"
};

export type OrderMapData = {
  period: MapPeriod;
  delivery: MapDeliveryFilter;
  range: { from: string | null; to: string }; // KST 날짜
  center: { lat: number; lng: number };
  totals: { orders: number; dawn: number; scheduled: number; express: number; revenue: number; locations: number };
  locations: MapLocation[];
};

const KST = 9 * 3600_000;
const kstYmd = (ms: number) => new Date(ms + KST).toISOString().slice(0, 10);

/** 기간 시작 시각 (UTC ISO) — 오늘 0시 / 7일 전 / 이번 달 1일 0시 (KST) */
function periodStart(period: MapPeriod, now = Date.now()): string | null {
  const today = kstYmd(now);
  if (period === "daily") return new Date(`${today}T00:00:00+09:00`).toISOString();
  if (period === "weekly") return new Date(now - 7 * 86400_000).toISOString();
  if (period === "monthly") return new Date(`${today.slice(0, 7)}-01T00:00:00+09:00`).toISOString();
  return null;
}

function splitAddress(address: string, bname: string | null) {
  const complex = address.match(/\(([^)]+)\)\s*$/)?.[1]?.trim() || null;
  const tokens = addressKey(address).split(" ");
  const guIdx = tokens.findIndex((t, i) => i > 0 && /[구군]$/.test(t));
  const gu = guIdx > 0 ? tokens[guIdx] : (tokens[1] ?? "");
  const road = tokens.slice(guIdx > 0 ? guIdx + 1 : 2).join(" "); // 도로명 + 건물번호
  return { complex, gu, road, area: [gu, bname].filter(Boolean).join(" ") };
}

export async function getOrderMap(period: MapPeriod, delivery: MapDeliveryFilter): Promise<OrderMapData> {
  const since = periodStart(period);
  const dawnOnly = delivery === "dawn";
  const rows = (await sql()`
    SELECT o.address, COALESCE(o.bname, u.bname) AS bname, o.delivery_type, o.total_amount, o.items,
           o.created_at, to_char(o.created_at AT TIME ZONE 'Asia/Seoul', 'MM/DD HH24:MI') AS at
    FROM orders o JOIN users u ON u.id = o.user_id
    WHERE o.status NOT IN ('pending', 'cancelled')
      AND (${since}::timestamptz IS NULL OR o.created_at >= ${since}::timestamptz)
      AND (${dawnOnly}::boolean = false OR o.delivery_type = 'dawn')
    ORDER BY o.created_at DESC
    LIMIT 5000
  `) as { address: string; bname: string | null; delivery_type: DeliveryType; total_amount: number; items: { name: string }[]; at: string }[];

  // 묶기: 단지명이 있으면 "구 + 동 + 단지", 없으면 도로명 주소
  const groups = new Map<string, Omit<MapLocation, "lat" | "lng" | "geocoded">>();
  for (const r of rows) {
    const { complex, gu, road, area } = splitAddress(r.address, r.bname);
    const key = complex ? `${gu}|${r.bname ?? ""}|${complex}` : addressKey(r.address);
    let g = groups.get(key);
    if (!g) {
      g = {
        key,
        label: complex ? [r.bname, complex].filter(Boolean).join(" ") : [r.bname, road].filter(Boolean).join(" ") || road,
        address: r.address,
        area,
        orders: 0, dawn: 0, scheduled: 0, express: 0, revenue: 0,
        recentMenus: [],
        lastOrderAt: r.at, // 최신 순으로 읽으므로 처음 본 주문이 가장 최근
      };
      groups.set(key, g);
    }
    g.orders++;
    g[r.delivery_type]++;
    g.revenue += r.total_amount;
    for (const it of r.items ?? []) {
      if (g.recentMenus.length < 5 && it?.name && !g.recentMenus.includes(it.name)) g.recentMenus.push(it.name);
    }
  }

  const list = [...groups.values()].sort((a, b) => b.orders - a.orders || b.revenue - a.revenue);
  const points = await geocodeMany(list.map((g) => g.address));
  const locations: MapLocation[] = list.map((g) => {
    const p = points.get(addressKey(g.address)) ?? { ...DEFAULT_CENTER, ok: false };
    return { ...g, lat: p.lat, lng: p.lng, geocoded: p.ok };
  });

  const ok = locations.filter((l) => l.geocoded);
  const center = ok.length
    ? { lat: ok.reduce((s, l) => s + l.lat * l.orders, 0) / ok.reduce((s, l) => s + l.orders, 0), lng: ok.reduce((s, l) => s + l.lng * l.orders, 0) / ok.reduce((s, l) => s + l.orders, 0) }
    : DEFAULT_CENTER;

  return {
    period,
    delivery,
    range: { from: since ? kstYmd(Date.parse(since)) : null, to: kstYmd(Date.now()) },
    center,
    totals: {
      orders: rows.length,
      dawn: locations.reduce((s, l) => s + l.dawn, 0),
      scheduled: locations.reduce((s, l) => s + l.scheduled, 0),
      express: locations.reduce((s, l) => s + l.express, 0),
      revenue: locations.reduce((s, l) => s + l.revenue, 0),
      locations: locations.length,
    },
    locations,
  };
}
