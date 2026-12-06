import "server-only";

/**
 * 고객·주문 분석 (관리자 전용) — orders · users · menus · reviews 실시간 집계.
 * 매출 집계는 결제 완료 이후 주문만 (결제 대기·취소 제외).
 * 시간은 모두 한국 시간(KST) 기준.
 */
import { sql } from "./db";
import { DELIVERY_TYPES, type DeliveryType } from "./delivery";

export const PERIODS = { all: "전체", "30d": "최근 30일", "7d": "최근 7일" } as const;
export type Period = keyof typeof PERIODS;
export const isPeriod = (v: unknown): v is Period => typeof v === "string" && v in PERIODS;

const WEEKDAYS = ["일", "월", "화", "수", "목", "금", "토"];

export type Analytics = {
  period: Period;
  generatedAt: string;
  kpi: {
    revenue: number;
    orders: number;
    avgOrderValue: number;
    buyers: number;
    members: number;
    newMembers: number;
    mileageOrderRatio: number; // 0~1 (주문 건수 기준)
    mileageRevenueRatio: number; // 0~1 (금액 기준)
    deliveryFeeRevenue: number;
  };
  regions: { area: string; orders: number; revenue: number; complexes: { name: string; orders: number }[] }[];
  topMenus: { menu_id: number; name: string; category: string; qty: number; revenue: number; rating: number | null; reviews: number }[];
  categories: { category: string; qty: number; revenue: number; share: number }[];
  hourly: number[]; // 0~23시 주문 수
  weekday: number[]; // 일~토 주문 수
  heatmap: number[][]; // [요일 0~6][시 0~23]
  delivery: { type: DeliveryType; label: string; orders: number; revenue: number; share: number }[];
  payment: { method: "mileage" | "card"; label: string; orders: number; revenue: number; share: number }[];
  vips: { user_id: number; name: string; login_id: string; area: string; orders: number; spent: number; last_order: string }[];
  insights: string[];
};

/** "서울 도봉구 노해로63가길 229 (○○아파트)" → { gu: "도봉구", complex: "○○아파트" } */
function parseAddress(address: string) {
  const complex = address.match(/\(([^)]+)\)\s*$/)?.[1]?.trim() ?? null;
  const tokens = address.replace(/\([^)]*\)\s*$/, "").trim().split(/\s+/);
  // "경기 성남시 분당구" 처럼 시+구 인 경우 구까지, 아니면 두 번째 토큰 (구·군·시)
  const guIdx = tokens.findIndex((t, i) => i > 0 && /[구군]$/.test(t));
  const gu = guIdx > 0 ? tokens.slice(1, guIdx + 1).join(" ") : (tokens[1] ?? "");
  const road = tokens[guIdx > 0 ? guIdx + 1 : 2] ?? "";
  return { gu, road, complex };
}

const pct = (n: number, total: number) => (total > 0 ? n / total : 0);

/** 24시간을 한 바퀴로 보고 2시간 묶음 중 주문이 가장 많은 구간 */
function peakWindow(hourly: number[]) {
  let best = -1;
  let start = 0;
  for (let h = 0; h < 24; h++) {
    const n = hourly[h] + hourly[(h + 1) % 24];
    if (n > best) {
      best = n;
      start = h;
    }
  }
  return best > 0 ? { start, end: (start + 2) % 24 || 24, orders: best } : null;
}

export async function getAnalytics(period: Period): Promise<Analytics> {
  const days = period === "7d" ? 7 : period === "30d" ? 30 : null;
  const since = days ? new Date(Date.now() - days * 86400_000).toISOString() : null;
  const db = sql();

  const [kpiRows, memberRows, regionRows, menuRows, catRows, timeRows, deliveryRows, paymentRows, vipRows] = await Promise.all([
    db`
      SELECT count(*)::int AS orders, COALESCE(sum(total_amount), 0)::bigint AS revenue,
             count(DISTINCT user_id)::int AS buyers,
             count(*) FILTER (WHERE payment_method = 'mileage')::int AS mileage_orders,
             COALESCE(sum(total_amount) FILTER (WHERE payment_method = 'mileage'), 0)::bigint AS mileage_revenue,
             COALESCE(sum(delivery_fee), 0)::bigint AS fee_revenue
      FROM orders
      WHERE status NOT IN ('pending', 'cancelled') AND (${since}::timestamptz IS NULL OR created_at >= ${since}::timestamptz)
    `,
    db`
      SELECT count(*)::int AS members,
             count(*) FILTER (WHERE ${since}::timestamptz IS NULL OR created_at >= ${since}::timestamptz)::int AS new_members
      FROM users
    `,
    db`
      SELECT o.address, COALESCE(o.bname, u.bname) AS bname, count(*)::int AS orders, sum(o.total_amount)::bigint AS revenue
      FROM orders o JOIN users u ON u.id = o.user_id
      WHERE o.status NOT IN ('pending', 'cancelled') AND (${since}::timestamptz IS NULL OR o.created_at >= ${since}::timestamptz)
      GROUP BY 1, 2
    `,
    db`
      WITH it AS (
        SELECT (i->>'menu_id')::bigint AS menu_id, i->>'name' AS name,
               (i->>'qty')::int AS qty, (i->>'price')::int * (i->>'qty')::int AS revenue
        FROM orders o, jsonb_array_elements(o.items) AS i
        WHERE o.status NOT IN ('pending', 'cancelled') AND (${since}::timestamptz IS NULL OR o.created_at >= ${since}::timestamptz)
      ), rv AS (SELECT menu_id, avg(rating) AS avg, count(*) AS n FROM reviews GROUP BY menu_id)
      SELECT it.menu_id::int, COALESCE(m.name, max(it.name)) AS name, COALESCE(m.category, '기타') AS category,
             sum(it.qty)::int AS qty, sum(it.revenue)::bigint AS revenue,
             round(max(rv.avg), 1)::float AS rating, COALESCE(max(rv.n), 0)::int AS reviews
      FROM it LEFT JOIN menus m ON m.id = it.menu_id LEFT JOIN rv ON rv.menu_id = it.menu_id
      GROUP BY it.menu_id, m.name, m.category
      ORDER BY qty DESC, revenue DESC
      LIMIT 10
    `,
    db`
      SELECT COALESCE(m.category, '기타') AS category, sum((i->>'qty')::int)::int AS qty,
             sum((i->>'price')::int * (i->>'qty')::int)::bigint AS revenue
      FROM orders o, jsonb_array_elements(o.items) AS i
      LEFT JOIN menus m ON m.id = (i->>'menu_id')::bigint
      WHERE o.status NOT IN ('pending', 'cancelled') AND (${since}::timestamptz IS NULL OR o.created_at >= ${since}::timestamptz)
      GROUP BY 1 ORDER BY revenue DESC
    `,
    db`
      SELECT extract(dow FROM created_at AT TIME ZONE 'Asia/Seoul')::int AS dow,
             extract(hour FROM created_at AT TIME ZONE 'Asia/Seoul')::int AS hour, count(*)::int AS n
      FROM orders
      WHERE status NOT IN ('pending', 'cancelled') AND (${since}::timestamptz IS NULL OR created_at >= ${since}::timestamptz)
      GROUP BY 1, 2
    `,
    db`
      SELECT delivery_type, count(*)::int AS orders, sum(total_amount)::bigint AS revenue
      FROM orders
      WHERE status NOT IN ('pending', 'cancelled') AND (${since}::timestamptz IS NULL OR created_at >= ${since}::timestamptz)
      GROUP BY 1
    `,
    db`
      SELECT payment_method, count(*)::int AS orders, sum(total_amount)::bigint AS revenue
      FROM orders
      WHERE status NOT IN ('pending', 'cancelled') AND (${since}::timestamptz IS NULL OR created_at >= ${since}::timestamptz)
      GROUP BY 1
    `,
    db`
      SELECT u.id::int AS user_id, u.name, u.login_id, u.address, u.bname,
             count(*)::int AS orders, sum(o.total_amount)::bigint AS spent,
             to_char(max(o.created_at) AT TIME ZONE 'Asia/Seoul', 'YYYY-MM-DD') AS last_order
      FROM orders o JOIN users u ON u.id = o.user_id
      WHERE o.status NOT IN ('pending', 'cancelled') AND (${since}::timestamptz IS NULL OR o.created_at >= ${since}::timestamptz)
      GROUP BY u.id
      ORDER BY orders DESC, spent DESC
      LIMIT 5
    `,
  ]);

  const k = kpiRows[0] as { orders: number; revenue: string; buyers: number; mileage_orders: number; mileage_revenue: string; fee_revenue: string };
  const mem = memberRows[0] as { members: number; new_members: number };
  const revenue = Number(k.revenue);

  // 지역: 구 + 동(없으면 도로명 일대) 로 묶고, 단지(건물)명은 그 안에서 집계
  const regionMap = new Map<string, { orders: number; revenue: number; complexes: Map<string, number> }>();
  for (const r of regionRows as { address: string; bname: string | null; orders: number; revenue: string }[]) {
    const { gu, road, complex } = parseAddress(r.address);
    const area = [gu, r.bname || (road ? `${road} 일대` : "")].filter(Boolean).join(" ") || "주소 미상";
    const cur = regionMap.get(area) ?? { orders: 0, revenue: 0, complexes: new Map() };
    cur.orders += r.orders;
    cur.revenue += Number(r.revenue);
    if (complex) cur.complexes.set(complex, (cur.complexes.get(complex) ?? 0) + r.orders);
    regionMap.set(area, cur);
  }
  const regions = [...regionMap.entries()]
    .map(([area, v]) => ({
      area,
      orders: v.orders,
      revenue: v.revenue,
      complexes: [...v.complexes.entries()].map(([name, orders]) => ({ name, orders })).sort((a, b) => b.orders - a.orders).slice(0, 3),
    }))
    .sort((a, b) => b.orders - a.orders || b.revenue - a.revenue)
    .slice(0, 10);

  const topMenus = (menuRows as (Analytics["topMenus"][number] & { revenue: string })[]).map((m) => ({ ...m, revenue: Number(m.revenue) }));
  const catTotal = (catRows as { revenue: string }[]).reduce((s, c) => s + Number(c.revenue), 0);
  const categories = (catRows as { category: string; qty: number; revenue: string }[]).map((c) => ({
    category: c.category,
    qty: c.qty,
    revenue: Number(c.revenue),
    share: pct(Number(c.revenue), catTotal),
  }));

  const hourly = Array(24).fill(0) as number[];
  const weekday = Array(7).fill(0) as number[];
  const heatmap = Array.from({ length: 7 }, () => Array(24).fill(0) as number[]);
  for (const t of timeRows as { dow: number; hour: number; n: number }[]) {
    hourly[t.hour] += t.n;
    weekday[t.dow] += t.n;
    heatmap[t.dow][t.hour] += t.n;
  }

  const dMap = new Map((deliveryRows as { delivery_type: DeliveryType; orders: number; revenue: string }[]).map((d) => [d.delivery_type, d]));
  const delivery = (Object.keys(DELIVERY_TYPES) as DeliveryType[]).map((t) => ({
    type: t,
    label: DELIVERY_TYPES[t].label,
    orders: dMap.get(t)?.orders ?? 0,
    revenue: Number(dMap.get(t)?.revenue ?? 0),
    share: pct(dMap.get(t)?.orders ?? 0, k.orders),
  }));
  const pMap = new Map((paymentRows as { payment_method: "mileage" | "card"; orders: number; revenue: string }[]).map((p) => [p.payment_method, p]));
  const payment = (["mileage", "card"] as const).map((m) => ({
    method: m,
    label: m === "mileage" ? "마일리지 결제" : "카드 결제",
    orders: pMap.get(m)?.orders ?? 0,
    revenue: Number(pMap.get(m)?.revenue ?? 0),
    share: pct(pMap.get(m)?.orders ?? 0, k.orders),
  }));

  const vips = (vipRows as { user_id: number; name: string; login_id: string; address: string; bname: string | null; orders: number; spent: string; last_order: string }[]).map(
    (v) => ({
      user_id: v.user_id,
      name: v.name,
      login_id: v.login_id,
      area: [parseAddress(v.address).gu, v.bname].filter(Boolean).join(" "),
      orders: v.orders,
      spent: Number(v.spent),
      last_order: v.last_order,
    }),
  );

  // 자동 인사이트 문구
  const insights: string[] = [];
  if (k.orders === 0) {
    insights.push(`${PERIODS[period]} 동안 결제 완료된 주문이 아직 없어요. 주문이 쌓이면 지역·시간대·인기 반찬 분석이 자동으로 채워져요.`);
  } else {
    const peak = peakWindow(hourly);
    const topRegion = regions[0];
    const lead = topRegion ? `가장 주문이 많은 지역은 '${topRegion.area}'(${topRegion.orders}건)이며` : "주문이";
    insights.push(peak ? `${lead}, 주로 '${peak.start}시~${peak.end}시' 사이에 주문이 집중됩니다.` : `${lead} 고르게 들어오고 있어요.`);
    const maxDow = weekday.indexOf(Math.max(...weekday));
    const topMenu = topMenus[0];
    insights.push(
      `${WEEKDAYS[maxDow]}요일 주문이 가장 많고(${weekday[maxDow]}건)` +
        (topMenu ? `, 가장 많이 팔린 반찬은 '${topMenu.name}'(${topMenu.qty.toLocaleString()}개)이에요.` : "요."),
    );
    const topDelivery = [...delivery].sort((a, b) => b.orders - a.orders)[0];
    const mileagePct = Math.round(pct(k.mileage_orders, k.orders) * 100);
    insights.push(
      `배송은 '${topDelivery.label}'이 ${Math.round(topDelivery.share * 100)}%로 가장 많고, 결제는 마일리지 ${mileagePct}% · 카드 ${100 - mileagePct}%예요.`,
    );
    if (k.orders < 10) insights.push(`아직 주문이 ${k.orders}건이라 경향이 바뀔 수 있어요. 주문이 쌓일수록 정확해져요.`);
  }

  return {
    period,
    generatedAt: new Date().toISOString(),
    kpi: {
      revenue,
      orders: k.orders,
      avgOrderValue: k.orders ? Math.round(revenue / k.orders) : 0,
      buyers: k.buyers,
      members: mem.members,
      newMembers: mem.new_members,
      mileageOrderRatio: pct(k.mileage_orders, k.orders),
      mileageRevenueRatio: pct(Number(k.mileage_revenue), revenue),
      deliveryFeeRevenue: Number(k.fee_revenue),
    },
    regions,
    topMenus,
    categories,
    hourly,
    weekday,
    heatmap,
    delivery,
    payment,
    vips,
    insights,
  };
}
