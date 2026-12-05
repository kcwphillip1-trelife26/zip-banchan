"use server";

/**
 * 카드 결제 준비 (장바구니 주문 결제창을 열기 직전에 호출). 마일리지 충전은 계좌이체 전용이라 카드로 받지 않습니다.
 * 금액은 브라우저가 아니라 서버가 DB 가격·설정으로 계산해 payments 테이블에 고정합니다.
 * 승인은 /api/payments/confirm 에서 이 금액과 대조한 뒤에만 이루어집니다.
 */
import { encryptField } from "@/lib/crypto";
import { checkOrderable, firstError, orderSchema, quoteOrder, type OrderInput } from "@/lib/order-core";
import { createPayment, type OrderPayload } from "@/lib/payments";
import { hit } from "@/lib/rate-limit";
import { tossCustomerKey } from "@/lib/toss";
import { requireUser } from "@/lib/user-auth";

export type PreparedPayment =
  | {
      ok: true;
      orderId: string;
      amount: number;
      orderName: string;
      customerKey: string;
      customerName: string;
      customerMobilePhone: string;
    }
  | { ok: false; message: string };

export async function prepareCardPaymentAction(
  input: { purpose: "order"; order: OrderInput },
): Promise<PreparedPayment> {
  const user = await requireUser("/checkout");
  if (!hit(`pay-prepare:${user.id}`, 10, 10 * 60_000)) {
    return { ok: false, message: "결제 시도가 너무 많아요. 10분 후 다시 시도해 주세요." };
  }

  const customer = {
    customerKey: tossCustomerKey(user.id),
    customerName: user.name,
    customerMobilePhone: user.phone.replace(/[^0-9]/g, ""),
  };

  // 카드 결제는 장바구니 주문 전용 (마일리지 충전은 계좌이체만 → 'charge' 요청은 거부)
  if (input?.purpose !== "order") return { ok: false, message: "카드 결제는 반찬 주문에서만 할 수 있어요." };
  const parsed = orderSchema.safeParse(input.order);
  if (!parsed.success) return { ok: false, message: firstError(parsed.error) };
  const o = parsed.data;

  const blocked = checkOrderable(user, o);
  if (blocked) return { ok: false, message: blocked };
  // 결제 금액 = 반찬 할인가 합계 + 배송비 (DB 설정값)
  const priced = await quoteOrder(o);
  if (!priced.ok) return { ok: false, message: priced.message };

  const first = priced.items[0].name;
  const orderName = (priced.items.length > 1 ? `${first} 외 ${priced.items.length - 1}건` : first).slice(0, 100);
  const { entrance_password, ...rest } = o;
  const payload: OrderPayload = {
    ...rest,
    items: priced.items.map((i) => ({ menu_id: i.menu_id, qty: i.qty })),
    entrance_password_enc: o.entrance_mode === "new" ? encryptField(entrance_password) : null,
  };
  const orderId = await createPayment({ userId: user.id, purpose: "order", amount: priced.total, orderName, payload });
  // (payload 에 배송 방식·희망 일시가 들어 있어 승인 직전·저장 때 같은 계산을 다시 함)
  return { ok: true, orderId, amount: priced.total, orderName, ...customer };
}
