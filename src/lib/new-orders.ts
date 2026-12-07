import "server-only";

/**
 * 관리자 "새 주문 도착" 알림용 주문 요약 (화면 알림창 · 휴대폰 푸시 공용)
 * - 결제 완료 이후 주문만 (결제 대기·취소 제외)
 * - 이름·전화번호·상세주소(동·호수)는 넣지 않음 → 잠금화면에 떠도 개인정보가 드러나지 않음
 */
import { sql } from "./db";
import { DELIVERY_TYPES, type DeliveryType } from "./delivery";

export type NewOrderAlert = {
  id: number;
  orderNo: string;
  area: string; // 예: "도봉구 방학동 · 신동아아파트"
  deliveryType: DeliveryType;
  deliveryLabel: string; // 예: "새벽배송"
  amount: number;
  menuSummary: string; // 예: "계란말이 2, 감자볶음 1 외 1개"
  paymentMethod: string; // 마일리지 / 카드결제
  at: string; // "HH:MM" (KST)
};

type Row = {
  id: number;
  order_no: string;
  address: string;
  bname: string | null;
  delivery_type: DeliveryType;
  total_amount: number;
  items: { name?: string; qty?: number }[] | null;
  payment_method: string | null;
  at: string;
};

/** "서울 도봉구 방학로 100 (신동아아파트)" + "방학동" → "도봉구 방학동 · 신동아아파트" */
function areaOf(address: string, bname: string | null) {
  const gu = address.match(/(\S+[구군])\s/)?.[1] ?? address.split(/\s+/)[1] ?? "";
  const complex = address.match(/\(([^)]+)\)\s*$/)?.[1]?.split(",").pop()?.trim();
  return [[gu, bname].filter(Boolean).join(" "), complex].filter(Boolean).join(" · ") || "주소 미상";
}

function menuSummaryOf(items: Row["items"]) {
  const list = (items ?? []).filter((i) => i?.name);
  if (!list.length) return "메뉴 정보 없음";
  const head = list.slice(0, 2).map((i) => `${i.name} ${Number(i.qty) || 1}`);
  return list.length > 2 ? `${head.join(", ")} 외 ${list.length - 2}개` : head.join(", ");
}

function toAlert(r: Row): NewOrderAlert {
  return {
    id: Number(r.id),
    orderNo: r.order_no,
    area: areaOf(r.address, r.bname),
    deliveryType: r.delivery_type,
    deliveryLabel: DELIVERY_TYPES[r.delivery_type]?.label ?? "배송",
    amount: r.total_amount,
    menuSummary: menuSummaryOf(r.items),
    paymentMethod: r.payment_method === "card" ? "카드결제" : r.payment_method === "transfer" ? "계좌이체" : "마일리지",
    at: r.at,
  };
}

/** 가장 최근 결제 완료 주문 번호(id) — 화면을 처음 열 때 기준점 */
export async function latestPaidOrderId(): Promise<number> {
  const r = (await sql()`SELECT COALESCE(max(id), 0)::bigint AS id FROM orders WHERE status NOT IN ('pending', 'cancelled')`) as { id: string }[];
  return Number(r[0]?.id ?? 0);
}

/** afterId 이후에 들어온 결제 완료 주문 (오래된 것부터, 최대 10개) */
export async function paidOrdersAfter(afterId: number): Promise<NewOrderAlert[]> {
  const rows = (await sql()`
    SELECT id, order_no, address, bname, delivery_type, total_amount, items, payment_method,
           to_char(created_at AT TIME ZONE 'Asia/Seoul', 'HH24:MI') AS at
    FROM orders
    WHERE id > ${afterId} AND status NOT IN ('pending', 'cancelled')
    ORDER BY id ASC
    LIMIT 10
  `) as Row[];
  return rows.map(toAlert);
}

/** 주문번호 하나의 요약 (푸시 발송용) */
export async function orderAlertByNo(orderNo: string): Promise<NewOrderAlert | null> {
  const rows = (await sql()`
    SELECT id, order_no, address, bname, delivery_type, total_amount, items, payment_method,
           to_char(created_at AT TIME ZONE 'Asia/Seoul', 'HH24:MI') AS at
    FROM orders WHERE order_no = ${orderNo}
  `) as Row[];
  return rows[0] ? toAlert(rows[0]) : null;
}
