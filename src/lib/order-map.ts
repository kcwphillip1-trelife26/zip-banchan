import "server-only";

/**
 * 아파트·상권별 주문 현황 지도 데이터 (관리자 전용)
 * - 결제 완료 이후 주문만 (결제 대기·취소 제외), 한국 시간 기준 기간
 * - 같은 아파트 단지(주소 괄호 안 건물명, 없으면 상세주소의 단지명)끼리, 없으면 같은 도로명 주소끼리 묶음
 *   (101동 502호 같은 동·호수는 묶는 기준에서 제외)
 */
import { sql } from "./db";
import type { DeliveryType } from "./delivery";
import { DEFAULT_CENTER, MAP_HOME, addressKey, geocodeMany } from "./geocode";

export const MAP_PERIODS = { daily: "일간(오늘)", weekly: "주간(7일)", monthly: "월간(이번 달)", all: "전체" } as const;
export type MapPeriod = keyof typeof MAP_PERIODS;
export const isMapPeriod = (v: unknown): v is MapPeriod => typeof v === "string" && v in MAP_PERIODS;
export type MapDeliveryFilter = "all" | "dawn";

export type MapLocation = {
  key: string;
  label: string; // 단지명 (예: 방학신동아1단지아파트) 또는 도로명 주소
  complex: string | null; // 아파트 단지명 (없으면 null)
  address: string; // 대표 도로명 주소 (동·호수 제외)
  area: string; // 구 동 — 지도를 축소하면 이 단위로 합쳐짐
  lat: number;
  lng: number;
  geocoded: boolean; // false = 좌표를 못 찾아 방학역 근처로 대체
  orders: number;
  dawn: number;
  scheduled: number;
  express: number;
  revenue: number;
  topMenus: { name: string; qty: number }[]; // 이 단지에서 많이 주문한 반찬 (수량 순 5개)
  lastOrderAt: string; // "MM/DD HH:MM"
};

export type OrderMapData = {
  period: MapPeriod;
  delivery: MapDeliveryFilter;
  range: { from: string | null; to: string }; // KST 날짜
  center: { lat: number; lng: number };
  home: { lat: number; lng: number }; // 주문이 없을 때 지도 중심 (방학역·창동역 일대)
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

/** 아파트 단지로 보이는 이름 (상세주소에서 단지명을 찾을 때) */
const COMPLEX_HINT = /(아파트|단지|빌라|맨션|타운|하이츠|캐슬|자이|푸르지오|래미안|힐스테이트|아이파크|e편한세상|더샵|주공|신동아|청구|한양|삼성|대림|두산|벽산|쌍용|동아|우성|극동|한신|럭키|현대|롯데|SK|LG)/i;

/** 상세주소 "신동아아파트 101동 502호" → "신동아아파트" (동·호·층 번호는 버림) */
function complexFromDetail(detail: string | null) {
  if (!detail) return null;
  const rest = detail
    .replace(/[0-9]+\s*(동|호|층)/g, " ")
    .replace(/[0-9]+\s*-\s*[0-9]+/g, " ")
    .replace(/[()]/g, " ")
    .replace(/\s+/g, " ")
    .replace(/^[\s,·]+|[\s,·]+$/g, "") // 앞뒤에 남은 쉼표만 정리 ("한양2,3,4차" 의 쉼표는 유지)
    .trim();
  return rest.length >= 2 && rest.length <= 30 && COMPLEX_HINT.test(rest) ? rest : null;
}

/** 같은 단지 판별용 이름: 공백·쉼표·점 제거 + 끝의 "아파트" 제거 ("쌍문 한양2.3.4차 아파트" = "쌍문한양2,3,4차아파트") */
const normComplex = (name: string) => name.replace(/[\s,.·]+/g, "").replace(/아파트$/, "").toLowerCase();

function splitAddress(address: string, detail: string | null, bname: string | null) {
  const complex = address.match(/\(([^)]+)\)\s*$/)?.[1]?.trim() || complexFromDetail(detail);
  const tokens = addressKey(address).split(" ");
  const guIdx = tokens.findIndex((t, i) => i > 0 && /[구군]$/.test(t));
  const gu = guIdx > 0 ? tokens[guIdx] : (tokens[1] ?? "");
  const road = tokens.slice(guIdx > 0 ? guIdx + 1 : 2).join(" "); // 도로명 + 건물번호
  return { complex, gu, road, area: [gu, bname].filter(Boolean).join(" ") || gu };
}

export async function getOrderMap(period: MapPeriod, delivery: MapDeliveryFilter): Promise<OrderMapData> {
  const since = periodStart(period);
  const dawnOnly = delivery === "dawn";
  const rows = (await sql()`
    SELECT o.address, o.address_detail, COALESCE(o.bname, u.bname) AS bname, o.delivery_type, o.total_amount, o.items,
           o.created_at, to_char(o.created_at AT TIME ZONE 'Asia/Seoul', 'MM/DD HH24:MI') AS at
    FROM orders o JOIN users u ON u.id = o.user_id
    WHERE o.status NOT IN ('pending', 'cancelled')
      AND (${since}::timestamptz IS NULL OR o.created_at >= ${since}::timestamptz)
      AND (${dawnOnly}::boolean = false OR o.delivery_type = 'dawn')
    ORDER BY o.created_at DESC
    LIMIT 5000
  `) as { address: string; address_detail: string | null; bname: string | null; delivery_type: DeliveryType; total_amount: number; items: { name: string; qty?: number }[]; at: string }[];

  // 묶기: 단지명이 있으면 "구 + 동 + 단지명(정규화)", 없으면 도로명 주소 (동·호수는 항상 제외)
  const groups = new Map<
    string,
    Omit<MapLocation, "lat" | "lng" | "geocoded" | "topMenus"> & { gu: string; menuQty: Map<string, number>; official: boolean }
  >();
  for (const r of rows) {
    const { complex, gu, road, area } = splitAddress(r.address, r.address_detail, r.bname);
    const official = /\([^)]+\)\s*$/.test(r.address); // 카카오 우편번호가 준 단지명 (손님이 쓴 상세주소보다 정확)
    const key = complex ? `${gu}|${r.bname ?? ""}|${normComplex(complex)}` : addressKey(r.address);
    let g = groups.get(key);
    if (!g) {
      g = {
        key,
        gu,
        label: complex ?? ([r.bname, road].filter(Boolean).join(" ") || road),
        complex: complex ?? null,
        address: addressKey(r.address),
        area,
        orders: 0, dawn: 0, scheduled: 0, express: 0, revenue: 0,
        menuQty: new Map(),
        official,
        lastOrderAt: r.at, // 최신 순으로 읽으므로 처음 본 주문이 가장 최근
      };
      groups.set(key, g);
    } else if (complex && official && !g.official) {
      // 같은 단지인데 지금까지 상세주소에서 뽑은 이름이었다면 공식 단지명·주소로 바꿔 표시
      Object.assign(g, { label: complex, complex, address: addressKey(r.address), official: true });
    }
    g.orders++;
    g[r.delivery_type]++;
    g.revenue += r.total_amount;
    for (const it of r.items ?? []) {
      if (it?.name) g.menuQty.set(it.name, (g.menuQty.get(it.name) ?? 0) + (Number(it.qty) || 1));
    }
  }

  const list = [...groups.values()].sort((a, b) => b.orders - a.orders || b.revenue - a.revenue);
  const points = await geocodeMany(list.map((g) => ({ address: g.address, hint: { gu: g.gu, complex: g.complex } })));
  const locations: MapLocation[] = list.map((g) => {
    const p = points.get(addressKey(g.address)) ?? { ...DEFAULT_CENTER, ok: false };
    const topMenus = [...g.menuQty.entries()].map(([name, qty]) => ({ name, qty })).sort((a, b) => b.qty - a.qty).slice(0, 5);
    return {
      key: g.key, label: g.label, complex: g.complex, address: g.address, area: g.area,
      orders: g.orders, dawn: g.dawn, scheduled: g.scheduled, express: g.express, revenue: g.revenue, lastOrderAt: g.lastOrderAt,
      topMenus, lat: p.lat, lng: p.lng, geocoded: p.ok,
    };
  });

  const ok = locations.filter((l) => l.geocoded);
  const center = ok.length
    ? { lat: ok.reduce((s, l) => s + l.lat * l.orders, 0) / ok.reduce((s, l) => s + l.orders, 0), lng: ok.reduce((s, l) => s + l.lng * l.orders, 0) / ok.reduce((s, l) => s + l.orders, 0) }
    : MAP_HOME;

  return {
    period,
    delivery,
    range: { from: since ? kstYmd(Date.parse(since)) : null, to: kstYmd(Date.now()) },
    center,
    home: MAP_HOME,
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
