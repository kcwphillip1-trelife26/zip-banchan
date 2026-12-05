/**
 * 새벽배송 공통 규칙 (서버·브라우저 공용, 비밀 정보 없음)
 */

/** 배송 가능 지역: 방학역 인근 서울 도봉구·노원구 */
export const DELIVERY_AREAS = ["도봉구", "노원구"] as const;
export const DELIVERY_HUB = { name: "방학역", lat: 37.6675, lon: 127.0443 };

export function isDeliverableAddress(address: string) {
  return /^서울(특별시)?\s+(도봉구|노원구)\s/.test(address.trim());
}

/* ============================ 배송 방식 3가지 ============================ */

export const DELIVERY_TYPES = {
  dawn: { label: "새벽배송", icon: "🌙", desc: "06:00 ~ 09:00", badge: "bg-indigo-100 text-indigo-800" },
  scheduled: { label: "지정시간 배송", icon: "⏰", desc: "원하는 날짜·시간에", badge: "bg-amber-100 text-amber-800" },
  express: { label: "즉시배송", icon: "⚡", desc: "주문 즉시 조리 후 바로 출발", badge: "bg-rose-100 text-rose-700" },
} as const;
export type DeliveryType = keyof typeof DELIVERY_TYPES;
export const DELIVERY_TYPE_KEYS = Object.keys(DELIVERY_TYPES) as [DeliveryType, ...DeliveryType[]];

/** 지정시간 배송: 지금부터 2시간 이후 ~ 7일 이내, 09:00~21:00 사이 (KST) */
export const SCHEDULED_RULE = { minLeadMin: 120, maxDays: 7, open: "09:00", close: "21:00" };
/** 즉시배송 접수 시간 (KST) — 이 시간 밖에는 즉시배송을 고를 수 없음 */
export const EXPRESS_HOURS = { open: "09:00", close: "20:00" };

export type DeliveryFees = { scheduled_delivery_fee: number; express_delivery_fee: number };

/** 배송비 (새벽배송은 항상 무료) */
export function deliveryFee(type: DeliveryType, fees: DeliveryFees) {
  if (type === "scheduled") return fees.scheduled_delivery_fee;
  if (type === "express") return fees.express_delivery_fee;
  return 0;
}

export const DOOR_LOCATIONS = ["문 앞", "현관 보온박스", "경비실", "무인 택배함", "기타 (요청사항에 적기)"] as const;

const KST_OFFSET = 9 * 3600_000;
const DAY = 24 * 3600_000;

/** KST 기준 "YYYY-MM-DD" (offsetDays 만큼 더함) */
export function kstDate(nowMs: number, offsetDays = 0) {
  return new Date(nowMs + KST_OFFSET + offsetDays * DAY).toISOString().slice(0, 10);
}

/**
 * 지금 주문하면 언제 받나?
 * - 오늘 마감 시각 전 → 내일 새벽
 * - 마감 이후 → 모레 새벽
 * deadlineMs: 이번 주문 회차의 마감 시각(UTC ms) — 카운트다운에 사용
 */
export function deliveryPlan(cutoff: string, nowMs = Date.now()) {
  const [h, m] = cutoff.split(":").map(Number);
  const todayKst = kstDate(nowMs);
  const cutoffTodayMs = Date.parse(`${todayKst}T${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:00+09:00`);
  const beforeCutoff = nowMs < cutoffTodayMs;
  return {
    deliveryDate: kstDate(nowMs, beforeCutoff ? 1 : 2),
    isTomorrow: beforeCutoff,
    deadlineMs: beforeCutoff ? cutoffTodayMs : cutoffTodayMs + DAY,
  };
}

/** KST 기준 "HH:MM" */
export function kstTime(nowMs: number) {
  return new Date(nowMs + KST_OFFSET).toISOString().slice(11, 16);
}

/** 즉시배송 접수 중인가? */
export function isExpressOpen(nowMs = Date.now()) {
  const t = kstTime(nowMs);
  return t >= EXPRESS_HOURS.open && t < EXPRESS_HOURS.close;
}

/**
 * 지정시간 희망 일시 검사. 문제 없으면 null, 있으면 손님에게 보여줄 문구.
 * graceMin: 결제창에 다녀오는 동안 시간이 지나는 것을 감안한 여유 (카드 승인 직전 재검사용)
 */
export function checkScheduled(date: string, time: string, nowMs = Date.now(), graceMin = 0): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return "희망 배송 날짜와 시간을 골라 주세요.";
  const at = Date.parse(`${date}T${time}:00+09:00`);
  if (Number.isNaN(at)) return "희망 배송 날짜를 다시 확인해 주세요.";
  if (time < SCHEDULED_RULE.open || time > SCHEDULED_RULE.close) {
    return `지정시간 배송은 ${SCHEDULED_RULE.open} ~ ${SCHEDULED_RULE.close} 사이로 골라 주세요.`;
  }
  if (at < nowMs + (SCHEDULED_RULE.minLeadMin - graceMin) * 60_000) {
    return `조리 시간이 필요해요. 지금부터 ${SCHEDULED_RULE.minLeadMin / 60}시간 이후로 골라 주세요.`;
  }
  if (date > kstDate(nowMs, SCHEDULED_RULE.maxDays)) return `${SCHEDULED_RULE.maxDays}일 이내 날짜로 골라 주세요.`;
  return null;
}

export function formatKoreanDate(ymd: string) {
  const d = new Date(`${ymd}T00:00:00+09:00`);
  const w = "일월화수목금토"[new Date(d.getTime() + KST_OFFSET).getUTCDay()];
  return `${Number(ymd.slice(5, 7))}월 ${Number(ymd.slice(8, 10))}일(${w})`;
}
