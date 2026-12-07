import "server-only";

/**
 * 카드 결제(토스페이먼츠) 흐름
 *
 *  1) prepare  : 결제창을 열기 전에 서버가 DB 가격으로 금액을 계산해 payments 에 'ready' 로 저장
 *  2) 결제창   : 손님이 카드 인증 → 토스가 /payment/success?paymentKey&orderId&amount 로 돌려보냄
 *  3) confirm  : /api/payments/confirm 이
 *                - 로그인 회원 = 결제 준비한 회원인지
 *                - 돌아온 amount = DB 에 고정해 둔 금액인지 (위변조 방지)
 *                - (주문) 지금 DB 가격·할인율·배송비로 다시 계산해도 같은 금액인지, 품절·희망 시간은 괜찮은지
 *                를 확인한 뒤에만 토스 승인 API 를 호출하고,
 *                승인 응답(status DONE, 금액·주문번호 일치)까지 확인되면 주문 저장 / 마일리지 적립.
 *                저장이 실패하면 결제를 자동 취소합니다.
 */
import { scheduleNewOrderPush } from "./push";
import { randomBytes } from "node:crypto";
import { sql } from "./db";
import { checkOrderable, newOrderNo, quoteOrder, type ParsedOrder } from "./order-core";
import { cancelTossPayment, confirmTossPayment, type TossPayment } from "./toss";
import type { CurrentUser } from "./user-auth";

export type OrderPayload = Omit<ParsedOrder, "entrance_password" | "items"> & {
  items: { menu_id: number; qty: number }[];
  entrance_password_enc: string | null; // 평문은 저장하지 않음
};
export type ChargePayload = { amount: number; bonus_rate: number; bonus_amount: number };

type PaymentRow = {
  id: number;
  toss_order_id: string;
  user_id: number;
  purpose: "order" | "charge";
  amount: number;
  payload: OrderPayload | ChargePayload;
  status: "ready" | "confirming" | "done" | "failed";
  payment_key: string | null;
  result_ref: string | null;
};

/** 결제창에 다녀오는 동안 지난 시간 여유 (지정시간 2시간 전 규칙·즉시배송 마감 재검사용) */
const CONFIRM_GRACE_MIN = 30;

export type ConfirmResult =
  | { ok: true; purpose: "order"; orderNo: string; amount: number; receiptUrl: string | null }
  | { ok: true; purpose: "charge"; amount: number; bonus: number; balance: number; receiptUrl: string | null }
  | { ok: false; status: number; message: string; retry?: boolean };

/** 토스 orderId: 6~64자 영문·숫자·-_  (주문 JBO-, 충전 JBC-) */
export function newTossOrderId(purpose: "order" | "charge") {
  return `JB${purpose === "order" ? "O" : "C"}-${Date.now().toString(36)}-${randomBytes(6).toString("hex")}`;
}

export async function createPayment(p: {
  userId: number;
  purpose: "order" | "charge";
  amount: number;
  orderName: string;
  payload: OrderPayload | ChargePayload;
}) {
  const orderId = newTossOrderId(p.purpose);
  await sql()`
    INSERT INTO payments (toss_order_id, user_id, purpose, amount, order_name, payload)
    VALUES (${orderId}, ${p.userId}, ${p.purpose}, ${p.amount}, ${p.orderName}, ${JSON.stringify(p.payload)}::jsonb)
  `;
  return orderId;
}

async function markFailed(id: number, code: string, message: string) {
  await sql()`
    UPDATE payments SET status = 'failed', fail_code = ${code.slice(0, 60)}, fail_message = ${message}, updated_at = now()
    WHERE id = ${id} AND status IN ('ready','confirming')
  `;
}

async function doneResult(p: PaymentRow): Promise<ConfirmResult> {
  if (p.purpose === "order") {
    const r = (await sql()`SELECT receipt_url FROM payments WHERE id = ${p.id}`) as { receipt_url: string | null }[];
    return { ok: true, purpose: "order", orderNo: p.result_ref ?? "", amount: p.amount, receiptUrl: r[0]?.receipt_url ?? null };
  }
  const c = p.payload as ChargePayload;
  const r = (await sql()`
    SELECT p.receipt_url, u.mileage_balance FROM payments p JOIN users u ON u.id = p.user_id WHERE p.id = ${p.id}
  `) as { receipt_url: string | null; mileage_balance: number }[];
  return { ok: true, purpose: "charge", amount: c.amount, bonus: c.bonus_amount, balance: r[0]?.mileage_balance ?? 0, receiptUrl: r[0]?.receipt_url ?? null };
}

/** 승인 후 DB 반영 (결제 상태 'done' 전환과 주문/적립을 한 문장으로) */
async function fulfil(p: PaymentRow, toss: TossPayment): Promise<ConfirmResult | null> {
  const receiptUrl = toss.receipt?.url ?? null;
  const method = (toss.method ?? "카드").slice(0, 30);
  const approvedAt = toss.approvedAt ?? new Date().toISOString();

  if (p.purpose === "order") {
    const o = p.payload as OrderPayload;
    const q = await quoteOrder(o, { graceMin: CONFIRM_GRACE_MIN });
    if (!q.ok || q.total !== p.amount) return null;
    const d = q.delivery;
    const orderNo = newOrderNo(d.date);

    const rows = (await sql()`
      WITH pay AS (
        UPDATE payments
           SET status = 'done', payment_key = ${toss.paymentKey}, method = ${method}, receipt_url = ${receiptUrl},
               approved_at = ${approvedAt}::timestamptz, result_ref = ${orderNo}, updated_at = now()
         WHERE id = ${p.id} AND status = 'confirming'
        RETURNING user_id
      )
      INSERT INTO orders (order_no, user_id, items, total_amount, used_mileage, delivery_date,
                          delivery_window_start, delivery_window_end, recipient_name, recipient_phone,
                          postcode, address, address_detail, entrance_password_enc, door_location,
                          emergency_contact_name, emergency_contact_phone, delivery_note, status,
                          payment_method, payment_key, delivery_type, delivery_fee, scheduled_at, bname)
      SELECT ${orderNo}, u.id, ${JSON.stringify(q.items)}::jsonb, ${p.amount}, 0, ${d.date}::date,
             ${d.windowStart}::time, ${d.windowEnd}::time, ${o.recipient_name}, ${o.recipient_phone},
             u.postcode, u.address, u.address_detail,
             CASE ${o.entrance_mode}::text WHEN 'saved' THEN u.entrance_password_enc
                                           WHEN 'new'   THEN ${o.entrance_password_enc}::text
                                           ELSE NULL END,
             ${o.door_location}, ${o.emergency_contact_name}, ${o.emergency_contact_phone},
             ${o.delivery_note || null}, 'paid', 'card', ${toss.paymentKey},
             ${d.type}, ${d.fee}, ${d.scheduledAt}::timestamptz, u.bname
      FROM pay JOIN users u ON u.id = pay.user_id
      RETURNING order_no
    `) as { order_no: string }[];
    if (!rows[0]) return null;
    return { ok: true, purpose: "order", orderNo: rows[0].order_no, amount: p.amount, receiptUrl };
  }

  const c = p.payload as ChargePayload;
  const rows = (await sql()`
    WITH pay AS (
      UPDATE payments
         SET status = 'done', payment_key = ${toss.paymentKey}, method = ${method}, receipt_url = ${receiptUrl},
             approved_at = ${approvedAt}::timestamptz, updated_at = now()
       WHERE id = ${p.id} AND status = 'confirming'
      RETURNING user_id
    ), req AS (
      INSERT INTO mileage_requests (user_id, amount, bonus_rate, bonus_amount, depositor_name, status,
                                    admin_memo, processed_at, payment_method, payment_key)
      SELECT pay.user_id, ${c.amount}, ${c.bonus_rate}, ${c.bonus_amount}, '카드결제', 'approved',
             '카드결제 자동 충전', now(), 'card', ${toss.paymentKey}
      FROM pay
      RETURNING id, user_id
    )
    UPDATE users u
       SET mileage_balance = u.mileage_balance + ${c.amount + c.bonus_amount}, updated_at = now()
      FROM req
     WHERE u.id = req.user_id
    RETURNING u.mileage_balance, req.id::text AS req_id
  `) as { mileage_balance: number; req_id: string }[];
  if (!rows[0]) return null;
  await sql()`UPDATE payments SET result_ref = ${rows[0].req_id} WHERE id = ${p.id}`;
  return { ok: true, purpose: "charge", amount: c.amount, bonus: c.bonus_amount, balance: rows[0].mileage_balance, receiptUrl };
}

export async function confirmPayment(
  user: CurrentUser,
  q: { paymentKey: string; orderId: string; amount: number },
): Promise<ConfirmResult> {
  const found = (await sql()`
    SELECT id::int, toss_order_id, user_id::int, purpose, amount, payload, status, payment_key, result_ref
    FROM payments WHERE toss_order_id = ${q.orderId} AND user_id = ${user.id}
  `) as PaymentRow[];
  const p = found[0];
  if (!p) return { ok: false, status: 404, message: "결제 정보를 찾을 수 없어요." };

  // 이미 처리된 결제 (새로고침 등) → 같은 결과를 다시 보여줌
  if (p.status === "done") {
    if (p.payment_key !== q.paymentKey) return { ok: false, status: 409, message: "이미 처리된 결제예요." };
    return doneResult(p);
  }
  if (p.status === "confirming") return { ok: false, status: 409, message: "결제를 처리하고 있어요. 잠시 후 새로고침해 주세요.", retry: true };
  if (p.status !== "ready") return { ok: false, status: 409, message: "이미 실패했거나 취소된 결제예요. 처음부터 다시 결제해 주세요." };

  // ① 금액 위변조 확인: 결제창에서 돌아온 금액 = 서버가 결제 전에 고정한 금액
  if (q.amount !== p.amount) {
    await markFailed(p.id, "AMOUNT_MISMATCH", `요청 ${q.amount} ≠ 서버 ${p.amount}`);
    return { ok: false, status: 400, message: "결제 금액이 주문 금액과 달라 결제를 진행하지 않았어요. (결제되지 않았어요)" };
  }

  // ② 주문이면 승인 직전에 DB 가격·할인·배송비·품절·배송지역·희망 시간을 다시 확인 (승인 전이라 실패해도 돈이 나가지 않음)
  if (p.purpose === "order") {
    const o = p.payload as OrderPayload;
    const blocked = checkOrderable(user, o);
    const q = blocked ? null : await quoteOrder(o, { graceMin: CONFIRM_GRACE_MIN });
    const reason =
      blocked ??
      (q && !q.ok
        ? q.message
        : q && q.total !== p.amount
          ? "그 사이 반찬 가격이나 배송비가 바뀌었어요. 장바구니를 확인하고 다시 결제해 주세요."
          : null);
    if (reason) {
      await markFailed(p.id, "ORDER_CHANGED", reason);
      return { ok: false, status: 409, message: `${reason} (결제되지 않았어요)` };
    }
  }

  // ③ 동시에 두 번 승인되지 않도록 선점
  const claimed = (await sql()`
    UPDATE payments SET status = 'confirming', updated_at = now() WHERE id = ${p.id} AND status = 'ready' RETURNING id
  `) as { id: number }[];
  if (!claimed[0]) return { ok: false, status: 409, message: "결제를 처리하고 있어요. 잠시 후 새로고침해 주세요.", retry: true };

  // ④ 토스 승인 API (여기서 실제 결제가 완료됨)
  const r = await confirmTossPayment({ paymentKey: q.paymentKey, orderId: p.toss_order_id, amount: p.amount });
  if (!r.ok) {
    if (r.network) {
      // 결과를 모름 → 다시 시도할 수 있게 되돌림 (Idempotency-Key 덕분에 재시도해도 한 번만 결제됨)
      await sql()`UPDATE payments SET status = 'ready', updated_at = now() WHERE id = ${p.id} AND status = 'confirming'`;
      return { ok: false, status: 502, message: r.message, retry: true };
    }
    await markFailed(p.id, r.code, r.message);
    return { ok: false, status: 400, message: `${r.message} (결제되지 않았어요)` };
  }

  // ⑤ 승인 응답 검증: 완료 상태 + 주문번호·금액·결제키 일치
  const t = r.payment;
  if (t.status !== "DONE" || t.orderId !== p.toss_order_id || t.totalAmount !== p.amount || t.paymentKey !== q.paymentKey) {
    await cancelTossPayment(t.paymentKey ?? q.paymentKey, "승인 응답 검증 실패");
    await markFailed(p.id, "VERIFY_FAILED", `status=${t.status} amount=${t.totalAmount}`);
    return { ok: false, status: 400, message: "결제 확인에 실패해 자동 취소했어요. 다시 시도해 주세요." };
  }

  // ⑥ DB 반영. 실패하면 결제를 취소해서 돈만 빠져나가는 일이 없게 함
  let result: ConfirmResult | null = null;
  try {
    result = await fulfil(p, t);
  } catch (e) {
    console.error("[payments] fulfil error", p.toss_order_id, e);
  }
  if (!result) {
    const c = await cancelTossPayment(t.paymentKey, "주문 저장 실패로 자동 취소");
    await markFailed(p.id, "FULFIL_FAILED", c.ok ? "저장 실패 → 결제 자동 취소됨" : `저장 실패, 취소도 실패: ${c.message}`);
    return {
      ok: false,
      status: 500,
      message: c.ok
        ? "주문을 저장하지 못해 결제를 자동으로 취소했어요. 다시 시도해 주세요."
        : "결제는 되었지만 처리 중 문제가 생겼어요. 가게로 연락 주시면 바로 확인해 드릴게요.",
    };
  }
  // 카드 결제로 새 주문이 확정된 순간에만 관리자 휴대폰 알림 (새로고침으로 같은 결제를 다시 확인할 때는 안 보냄)
  if (result.ok && result.purpose === "order" && result.orderNo) scheduleNewOrderPush(result.orderNo);
  return result;
}
