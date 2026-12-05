import "server-only";

/**
 * 주문 검증·금액 계산 (마일리지 결제와 카드 결제가 함께 씀).
 * 금액은 항상 DB 가격으로 서버가 다시 계산합니다. 브라우저가 보낸 가격·합계는 쓰지 않습니다.
 */
import { randomBytes } from "node:crypto";
import { z } from "zod";
import { getSiteSettings, sql } from "./db";
import { salePrice } from "./menu-constants";
import {
  DELIVERY_TYPE_KEYS,
  DOOR_LOCATIONS,
  EXPRESS_HOURS,
  checkScheduled,
  deliveryFee,
  deliveryPlan,
  isDeliverableAddress,
  isExpressOpen,
  kstDate,
  kstTime,
  type DeliveryType,
} from "./delivery";
import type { CurrentUser } from "./user-auth";

export const phone = (label: string) =>
  z
    .string()
    .trim()
    .transform((v) => v.replace(/[^0-9]/g, ""))
    .refine((v) => /^0\d{8,10}$/.test(v), `${label}를 정확히 입력해 주세요.`)
    .transform((v) => v.replace(/^(\d{2,3})(\d{3,4})(\d{4})$/, "$1-$2-$3"));

export const firstError = (e: z.ZodError) => e.issues[0]?.message ?? "입력 내용을 확인해 주세요.";

/** 마일리지 충전 금액 규칙 (계좌이체·카드 공통) */
export const chargeAmount = z.coerce
  .number({ error: "충전 금액을 입력해 주세요." })
  .int("충전 금액은 1,000원 단위로 입력해 주세요.")
  .min(10_000, "1만원 이상부터 충전할 수 있어요.")
  .max(1_000_000, "한 번에 100만원까지 충전할 수 있어요.")
  .refine((v) => v % 1000 === 0, "충전 금액은 1,000원 단위로 입력해 주세요.");

export const orderSchema = z
  .object({
    items: z
      .array(z.object({ menu_id: z.number().int().positive(), qty: z.number().int().min(1).max(20) }))
      .min(1, "장바구니가 비어 있어요.")
      .max(30),
    delivery_type: z.enum(DELIVERY_TYPE_KEYS, { error: "배송 방식을 골라 주세요." }).default("dawn"),
    scheduled_date: z.string().trim().max(10).default(""), // 지정시간 배송만 (YYYY-MM-DD)
    scheduled_time: z.string().trim().max(5).default(""), // 지정시간 배송만 (HH:MM)
    recipient_name: z.string().trim().min(1, "받는 분 이름을 입력해 주세요.").max(30),
    recipient_phone: phone("받는 분 연락처"),
    door_location: z.enum(DOOR_LOCATIONS, { error: "물건 놓을 곳을 골라 주세요." }),
    entrance_mode: z.enum(["saved", "new", "none"]),
    entrance_password: z.string().trim().max(30).default(""),
    emergency_contact_name: z.string().trim().min(1, "비상연락처 이름(관계)을 입력해 주세요.").max(30),
    emergency_contact_phone: phone("비상연락처 번호"),
    delivery_note: z.string().trim().max(200).default(""),
  })
  .refine((v) => v.entrance_mode !== "new" || v.entrance_password.length > 0, {
    message: "공동현관 비밀번호를 입력해 주세요.",
  });

export type OrderInput = z.input<typeof orderSchema>;
export type ParsedOrder = z.output<typeof orderSchema>;
/** price = 실제 결제 단가(할인가). list_price·discount_rate 는 주문 당시 정가·할인율 기록 */
export type OrderItem = { menu_id: number; name: string; price: number; list_price: number; discount_rate: number; qty: number };

/** 주문 가능 여부(배송지역·공동현관) 확인 */
export function checkOrderable(user: Pick<CurrentUser, "address" | "has_entrance_password">, o: Pick<ParsedOrder, "entrance_mode">) {
  if (!isDeliverableAddress(user.address)) {
    return "죄송해요, 회원님 주소는 아직 새벽배송 지역(도봉구·노원구)이 아니에요.";
  }
  if (o.entrance_mode === "saved" && !user.has_entrance_password) {
    return "저장된 공동현관 비밀번호가 없어요. 새로 입력하거나 '없음'을 골라 주세요.";
  }
  return null;
}

/**
 * 장바구니 → DB 현재 가격·할인율로 주문 줄·합계 계산 (품절·삭제 메뉴가 있으면 오류).
 * 마일리지 결제, 카드 결제 준비, 카드 승인 직전 재검증이 모두 이 함수를 써서 같은 할인가로 계산합니다.
 */
export async function priceItems(
  list: { menu_id: number; qty: number }[],
): Promise<{ ok: true; items: OrderItem[]; total: number } | { ok: false; message: string }> {
  // 같은 메뉴 여러 줄 합치기
  const qtyById = new Map<number, number>();
  for (const it of list) qtyById.set(it.menu_id, Math.min(20, (qtyById.get(it.menu_id) ?? 0) + it.qty));
  const ids = [...qtyById.keys()];

  const menus = (await sql()`
    SELECT id::int, name, price, discount_rate::int, is_sold_out FROM menus WHERE id = ANY(${ids}::bigint[])
  `) as { id: number; name: string; price: number; discount_rate: number; is_sold_out: boolean }[];
  if (menus.length !== ids.length) return { ok: false, message: "판매가 끝난 메뉴가 있어요. 장바구니를 확인해 주세요." };
  const soldOut = menus.filter((m) => m.is_sold_out).map((m) => m.name);
  if (soldOut.length) return { ok: false, message: `품절된 메뉴가 있어요: ${soldOut.join(", ")}` };

  const items = menus.map((m) => ({
    menu_id: m.id,
    name: m.name,
    price: salePrice(m.price, m.discount_rate),
    list_price: m.price,
    discount_rate: m.discount_rate,
    qty: qtyById.get(m.id)!,
  }));
  return { ok: true, items, total: items.reduce((s, i) => s + i.price * i.qty, 0) };
}

/** 주문번호: JB + 배송일(YYMMDD) + 랜덤 */
export function newOrderNo(deliveryDate: string) {
  return `JB${deliveryDate.slice(2).replaceAll("-", "")}-${randomBytes(3).toString("hex").toUpperCase()}`;
}

/* ============================ 배송 방식 · 최종 금액 ============================ */

export type ResolvedDelivery = {
  type: DeliveryType;
  fee: number;
  date: string; // orders.delivery_date
  windowStart: string; // HH:MM
  windowEnd: string;
  scheduledAt: string | null; // ISO (+09:00)
};

/**
 * 배송 방식 → 배송일·시간·배송비 (배송비는 항상 DB 설정값으로)
 * graceMin: 카드 결제창에 다녀오는 시간 여유 (승인 직전 재검사 때만)
 */
export function resolveDelivery(
  o: { delivery_type?: DeliveryType; scheduled_date?: string; scheduled_time?: string },
  settings: { order_cutoff_time: string; scheduled_delivery_fee: number; express_delivery_fee: number },
  nowMs = Date.now(),
  graceMin = 0,
): { ok: true; delivery: ResolvedDelivery } | { ok: false; message: string } {
  const type = o.delivery_type ?? "dawn"; // 예전 결제 준비 기록에는 값이 없음 → 새벽배송
  const fee = deliveryFee(type, settings);
  if (type === "scheduled") {
    const date = o.scheduled_date ?? "";
    const time = o.scheduled_time ?? "";
    const err = checkScheduled(date, time, nowMs, graceMin);
    if (err) return { ok: false, message: err };
    return { ok: true, delivery: { type, fee, date, windowStart: time, windowEnd: time, scheduledAt: `${date}T${time}:00+09:00` } };
  }
  if (type === "express") {
    // 승인 직전 재검사에서는 마감 직후 몇 분은 봐줌 (결제창에 다녀오는 시간)
    if (!isExpressOpen(nowMs - graceMin * 60_000)) {
      return { ok: false, message: `즉시배송은 ${EXPRESS_HOURS.open} ~ ${EXPRESS_HOURS.close}에만 받아요. 새벽배송이나 지정시간 배송을 골라 주세요.` };
    }
    const t = kstTime(nowMs);
    return { ok: true, delivery: { type, fee, date: kstDate(nowMs), windowStart: t, windowEnd: t, scheduledAt: null } };
  }
  const { deliveryDate } = deliveryPlan(settings.order_cutoff_time, nowMs);
  return { ok: true, delivery: { type: "dawn", fee: 0, date: deliveryDate, windowStart: "06:00", windowEnd: "09:00", scheduledAt: null } };
}

/**
 * 주문 최종 금액 = 반찬 할인가 합계 + 배송비.
 * 마일리지 결제 · 카드 결제 준비 · 카드 승인 직전 검증 · 승인 후 저장이 모두 이 함수로 계산합니다.
 */
export async function quoteOrder(
  o: { items: { menu_id: number; qty: number }[]; delivery_type?: DeliveryType; scheduled_date?: string; scheduled_time?: string },
  opts: { graceMin?: number; nowMs?: number } = {},
): Promise<
  | { ok: true; items: OrderItem[]; itemsTotal: number; delivery: ResolvedDelivery; total: number }
  | { ok: false; message: string }
> {
  const settings = await getSiteSettings();
  const d = resolveDelivery(o, settings, opts.nowMs ?? Date.now(), opts.graceMin ?? 0);
  if (!d.ok) return d;
  const priced = await priceItems(o.items);
  if (!priced.ok) return priced;
  return { ok: true, items: priced.items, itemsTotal: priced.total, delivery: d.delivery, total: priced.total + d.delivery.fee };
}
