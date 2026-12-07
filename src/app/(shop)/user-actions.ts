"use server";

/**
 * 손님용 Server Actions (회원가입·로그인·충전 신청·주문 결제).
 * 가격·잔액·배송일·주소는 모두 서버/DB 값으로 다시 계산합니다 (브라우저 값은 믿지 않음).
 */
import { scheduleNewOrderPush } from "@/lib/push";
import { randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { encryptField } from "@/lib/crypto";
import { sql } from "@/lib/db";
import { DOOR_LOCATIONS } from "@/lib/delivery";
import { chargeAmount, checkOrderable, firstError, newOrderNo, orderSchema, phone, quoteOrder, type OrderInput } from "@/lib/order-core";
import { clientIp, hit, reset } from "@/lib/rate-limit";
import { clearUserCookie, issueUserCookie, requireUser, safeNext } from "@/lib/user-auth";

export type FormResult = { ok: boolean; message: string; fields?: Record<string, string> };

/** 오류 시 입력값 되돌려주기 (비밀번호류는 절대 돌려주지 않음) */
function echoFields(fd: FormData) {
  const out: Record<string, string> = {};
  for (const [k, v] of fd) {
    if (typeof v === "string" && !/password/i.test(k) && !k.startsWith("$")) out[k] = v;
  }
  return out;
}

/* ============================ 회원가입 ============================ */

const signupSchema = z
  .object({
    login_id: z.string().trim().toLowerCase().regex(/^[a-z0-9_]{4,20}$/, "아이디는 영문 소문자·숫자 4~20자로 만들어 주세요."),
    password: z.string().min(8, "비밀번호는 8자 이상이어야 해요.").max(72, "비밀번호가 너무 길어요."),
    password_confirm: z.string(),
    name: z.string().trim().min(1, "이름을 입력해 주세요.").max(30),
    phone: phone("휴대폰 번호"),
    email: z.union([z.literal(""), z.email("이메일 형식을 확인해 주세요.")]).default(""),
    postcode: z.string().regex(/^\d{5}$/, "우편번호 찾기로 주소를 선택해 주세요."),
    address: z.string().trim().min(5, "우편번호 찾기로 주소를 선택해 주세요.").max(200),
    address_detail: z.string().trim().min(1, "상세주소(동·호수)를 입력해 주세요.").max(100),
    // 카카오 우편번호의 법정동 (예: 방학동) — 주문 지역 분석용, 없으면 비움
    bname: z.string().trim().max(30).regex(/^[가-힣0-9.·]*$/, "주소를 다시 선택해 주세요.").default(""),
    entrance_mode: z.enum(["password", "none"]),
    entrance_password: z.string().trim().max(30, "공동현관 비밀번호가 너무 길어요.").default(""),
    door_location: z.enum(DOOR_LOCATIONS, { error: "물건 놓을 곳을 골라 주세요." }),
    emergency_contact_name: z.string().trim().min(1, "비상연락처 이름(관계)을 입력해 주세요.").max(30),
    emergency_contact_phone: phone("비상연락처 번호"),
    delivery_note: z.string().trim().max(200).default(""),
    agree: z.literal("on", { error: "개인정보 수집·이용에 동의해 주세요." }),
  })
  .refine((v) => v.password === v.password_confirm, { message: "비밀번호 확인이 일치하지 않아요.", path: ["password_confirm"] })
  .refine((v) => v.entrance_mode === "none" || v.entrance_password.length > 0, {
    message: "공동현관 비밀번호를 입력하거나 '없음(자유 출입)'을 선택해 주세요.",
    path: ["entrance_password"],
  });

export async function signupAction(_prev: FormResult | null, fd: FormData): Promise<FormResult> {
  if (!hit(`signup:${await clientIp()}`, 10, 60 * 60_000)) {
    return { ok: false, message: "가입 시도가 너무 많아요. 잠시 후 다시 시도해 주세요." };
  }
  const parsed = signupSchema.safeParse(Object.fromEntries(fd));
  if (!parsed.success) return { ok: false, message: firstError(parsed.error), fields: echoFields(fd) };
  const v = parsed.data;

  const hash = await bcrypt.hash(v.password, 10);
  const entranceEnc = v.entrance_mode === "password" ? encryptField(v.entrance_password) : null;

  let userId: number;
  try {
    const rows = (await sql()`
      INSERT INTO users (login_id, password_hash, name, phone, email, postcode, address, address_detail,
                         entrance_password_enc, door_location, emergency_contact_name, emergency_contact_phone, delivery_note, bname)
      VALUES (${v.login_id}, ${hash}, ${v.name}, ${v.phone}, ${v.email || null}, ${v.postcode}, ${v.address},
              ${v.address_detail}, ${entranceEnc}, ${v.door_location}, ${v.emergency_contact_name},
              ${v.emergency_contact_phone}, ${v.delivery_note || null}, ${v.bname || null})
      RETURNING id::int
    `) as { id: number }[];
    userId = rows[0].id;
  } catch (e) {
    if ((e as { code?: string }).code === "23505") return { ok: false, message: "이미 사용 중인 아이디예요.", fields: echoFields(fd) };
    throw e;
  }

  await issueUserCookie(userId);
  redirect(fd.get("next") ? safeNext(fd.get("next")) : "/?welcome=1");
}

/* ============================ 로그인 / 로그아웃 ============================ */

// 존재하지 않는 아이디도 같은 시간이 걸리게 하는 더미 해시 (아이디 존재 여부 추측 방지)
let dummyHash: string | null = null;
const getDummyHash = async () => (dummyHash ??= await bcrypt.hash(randomBytes(16).toString("hex"), 10));

export async function loginAction(_prev: FormResult | null, fd: FormData): Promise<FormResult> {
  const loginId = String(fd.get("login_id") ?? "").trim().toLowerCase();
  const password = String(fd.get("password") ?? "");
  const key = `login:${await clientIp()}:${loginId}`;
  if (!hit(key, 8, 10 * 60_000)) return { ok: false, message: "로그인 시도가 너무 많아요. 10분 후 다시 시도해 주세요." };
  if (!loginId || !password) return { ok: false, message: "아이디와 비밀번호를 입력해 주세요.", fields: { login_id: loginId } };

  const rows = (await sql()`SELECT id::int, password_hash FROM users WHERE login_id = ${loginId}`) as {
    id: number;
    password_hash: string;
  }[];
  const ok = await bcrypt.compare(password, rows[0]?.password_hash ?? (await getDummyHash()));
  if (!rows[0] || !ok) return { ok: false, message: "아이디 또는 비밀번호가 맞지 않아요.", fields: { login_id: loginId } };

  reset(key);
  await issueUserCookie(rows[0].id);
  redirect(safeNext(fd.get("next"), "/"));
}

export async function logoutAction() {
  await clearUserCookie();
  redirect("/");
}

/* ============================ 마일리지 충전 신청 ============================ */

const chargeSchema = z.object({
  amount: chargeAmount,
  depositor_name: z.string().trim().min(1, "입금자명을 입력해 주세요.").max(30),
});

export async function requestChargeAction(_prev: FormResult | null, fd: FormData): Promise<FormResult> {
  const user = await requireUser("/mypage");
  const parsed = chargeSchema.safeParse(Object.fromEntries(fd));
  if (!parsed.success) return { ok: false, message: firstError(parsed.error) };
  const { amount, depositor_name } = parsed.data;

  // 대기 중 신청이 3건 미만일 때만 등록 + 보너스율은 신청 시점 설정값으로 고정 (한 문장으로 처리)
  const rows = (await sql()`
    INSERT INTO mileage_requests (user_id, amount, bonus_rate, bonus_amount, depositor_name)
    SELECT ${user.id}, ${amount}, s.mileage_bonus_rate, floor(${amount} * s.mileage_bonus_rate / 100)::int, ${depositor_name}
    FROM site_settings s
    WHERE s.id = 1
      AND (SELECT count(*) FROM mileage_requests WHERE user_id = ${user.id} AND status = 'pending') < 3
    RETURNING bonus_amount
  `) as { bonus_amount: number }[];
  if (!rows[0]) return { ok: false, message: "승인 대기 중인 신청이 3건 있어요. 승인 후 다시 신청해 주세요." };

  revalidatePath("/mypage");
  revalidatePath("/admin/members");
  return {
    ok: true,
    message: `${amount.toLocaleString()}원 충전 신청 완료! 입금이 확인되면 보너스 ${rows[0].bonus_amount.toLocaleString()}P와 함께 적립돼요.`,
  };
}

/* ============================ 주문 결제 (마일리지 차감) — 카드 결제는 payment-actions.ts ============================ */

export type { OrderInput };
export type OrderResult = FormResult & { orderNo?: string };

export async function placeOrderAction(input: OrderInput): Promise<OrderResult> {
  const user = await requireUser("/checkout");
  const parsed = orderSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: firstError(parsed.error) };
  const o = parsed.data;

  const blocked = checkOrderable(user, o);
  if (blocked) return { ok: false, message: blocked };

  // 반찬 할인가 합계 + 배송비 (DB 설정값) — 브라우저가 보낸 금액은 쓰지 않음
  const q = await quoteOrder(o);
  if (!q.ok) return { ok: false, message: q.message };
  const { items, total, delivery: d } = q;

  const newEntrance = o.entrance_mode === "new" ? encryptField(o.entrance_password) : null;
  const orderNo = newOrderNo(d.date);

  // 잔액 차감 + 주문 생성을 "한 문장"으로 → 둘 중 하나만 되는 일이 없고, 잔액이 모자라면 아무 것도 안 바뀜
  const rows = (await sql()`
    WITH paid AS (
      UPDATE users
         SET mileage_balance = mileage_balance - ${total}, updated_at = now()
       WHERE id = ${user.id} AND mileage_balance >= ${total}
      RETURNING id, postcode, address, address_detail, entrance_password_enc, bname
    )
    INSERT INTO orders (order_no, user_id, items, total_amount, used_mileage, delivery_date,
                        delivery_window_start, delivery_window_end, recipient_name, recipient_phone,
                        postcode, address, address_detail, entrance_password_enc, door_location,
                        emergency_contact_name, emergency_contact_phone, delivery_note, status, payment_method,
                        delivery_type, delivery_fee, scheduled_at, bname)
    SELECT ${orderNo}, paid.id, ${JSON.stringify(items)}::jsonb, ${total}, ${total}, ${d.date}::date,
           ${d.windowStart}::time, ${d.windowEnd}::time, ${o.recipient_name}, ${o.recipient_phone},
           paid.postcode, paid.address, paid.address_detail,
           CASE ${o.entrance_mode}::text WHEN 'saved' THEN paid.entrance_password_enc
                                         WHEN 'new'   THEN ${newEntrance}::text
                                         ELSE NULL END,
           ${o.door_location}, ${o.emergency_contact_name}, ${o.emergency_contact_phone},
           ${o.delivery_note || null}, 'paid', 'mileage',
           ${d.type}, ${d.fee}, ${d.scheduledAt}::timestamptz, paid.bname
    FROM paid
    RETURNING order_no
  `) as { order_no: string }[];

  if (!rows[0]) {
    return {
      ok: false,
      message: `마일리지가 ${(total - user.mileage_balance).toLocaleString()}P 부족해요. 마이페이지에서 충전 신청을 해 주세요.`,
    };
  }

  revalidatePath("/mypage");
  revalidatePath("/admin/orders");
  scheduleNewOrderPush(rows[0].order_no); // 관리자 휴대폰 알림 (응답 뒤 발송 · 실패해도 주문은 그대로)
  return { ok: true, message: "주문이 완료되었어요!", orderNo: rows[0].order_no };
}
