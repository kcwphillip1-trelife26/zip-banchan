import "server-only";

/**
 * 관리자 휴대폰 주문 알림 (Web Push, web-push 패키지)
 * - VAPID_PRIVATE_KEY 는 서버에서만 사용 (브라우저에는 공개키만 전달)
 * - 키가 없거나 발송이 실패해도 절대 예외를 밖으로 던지지 않음 → 손님 주문·결제는 항상 그대로 성공
 * - 만료된 구독(기기에서 알림 끔·앱 삭제)은 발송 결과 404/410 을 받으면 자동 삭제
 */
import { after } from "next/server";
import webpush, { type PushSubscription } from "web-push";
import { getSiteSettings, sql } from "./db";
import { orderAlertByNo, type NewOrderAlert } from "./new-orders";

export const PUSH_TITLE = "🛎️ 집반찬 새 주문 도착!";

const publicKey = () => process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim() ?? "";
const privateKey = () => process.env.VAPID_PRIVATE_KEY?.trim() ?? "";

/** 서버에 푸시 키가 모두 있는가 */
export const pushConfigured = () => !!publicKey() && !!privateKey();
export const vapidPublicKey = () => publicKey();

/* ---------------- 구독 테이블 (없으면 자동 생성) ---------------- */

let tableReady: Promise<void> | null = null;
function ensureTable() {
  tableReady ??= (async () => {
    await sql()`
      CREATE TABLE IF NOT EXISTS admin_push_subscriptions (
        id            BIGSERIAL    PRIMARY KEY,
        endpoint      TEXT         NOT NULL UNIQUE,
        p256dh        TEXT         NOT NULL,
        auth          TEXT         NOT NULL,
        user_agent    TEXT,
        created_at    TIMESTAMPTZ  NOT NULL DEFAULT now(),
        last_sent_at  TIMESTAMPTZ
      )
    `;
  })().catch((e) => {
    tableReady = null; // 다음 번에 다시 시도
    throw e;
  });
  return tableReady;
}

export type SubscriptionInput = { endpoint: string; keys: { p256dh: string; auth: string } };

export async function saveSubscription(s: SubscriptionInput, userAgent: string | null) {
  await ensureTable();
  await sql()`
    INSERT INTO admin_push_subscriptions (endpoint, p256dh, auth, user_agent)
    VALUES (${s.endpoint}, ${s.keys.p256dh}, ${s.keys.auth}, ${userAgent?.slice(0, 300) ?? null})
    ON CONFLICT (endpoint) DO UPDATE SET p256dh = EXCLUDED.p256dh, auth = EXCLUDED.auth, user_agent = EXCLUDED.user_agent
  `;
}

export async function deleteSubscription(endpoint: string) {
  await ensureTable();
  await sql()`DELETE FROM admin_push_subscriptions WHERE endpoint = ${endpoint}`;
}

export async function hasSubscription(endpoint: string) {
  await ensureTable();
  const r = (await sql()`SELECT 1 FROM admin_push_subscriptions WHERE endpoint = ${endpoint}`) as unknown[];
  return r.length > 0;
}

/* ---------------- 발송 ---------------- */

let vapidSet = false;
async function setupVapid() {
  if (vapidSet) return;
  // 푸시 서버(애플·구글)에 보내는 연락처. 개인 이메일은 쓰지 않고 가게 대표 메일 → 사이트 주소 순
  const s = await getSiteSettings().catch(() => null);
  const site = process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "https://localhost";
  const subject = process.env.VAPID_SUBJECT?.trim() || (s?.footer_email ? `mailto:${s.footer_email}` : site);
  webpush.setVapidDetails(subject, publicKey(), privateKey());
  vapidSet = true;
}

export type PushPayload = { title: string; body: string; url: string; tag: string };

type SubRow = { id: number; endpoint: string; p256dh: string; auth: string };

/**
 * 푸시 서버(구글 FCM·애플 APNs) 전달 옵션
 * - urgency "high": 안드로이드 도즈(절전)·아이폰 저전력 상태에서도 미루지 않고 바로 잠금화면으로 전달
 * - TTL 60초: 휴대폰이 꺼져 있거나 통신이 끊겨 60초 안에 못 받으면 그 알림은 버림 (늦게 몰려오는 옛 알림 방지)
 */
const SEND_OPTIONS = { TTL: 60, urgency: "high" as const, timeout: 8000 };

/** 실패 이유를 사장님이 이해할 수 있는 말로 */
function failReason(code: number | undefined, message: string) {
  if (code === 404 || code === 410) return "이 기기의 알림 등록이 만료됐어요. [🔔 휴대폰 주문 알림 켜기]를 다시 눌러 주세요.";
  if (code === 403 || code === 401) return "알림 키(VAPID)가 등록 때와 달라요. 알림을 다시 켜 주세요.";
  if (code === 400 || code === 413) return "푸시 서버가 요청을 거절했어요.";
  if (code && code >= 500) return "푸시 서버(구글·애플)가 잠시 응답하지 않아요. 잠시 후 다시 시도해 주세요.";
  return message ? `푸시 전송 실패: ${message.slice(0, 80)}` : "푸시 전송에 실패했어요.";
}

export type SendReport = { sent: number; removed: number; failed: number; reasons: string[] };

async function sendTo(rows: SubRow[], payload: PushPayload): Promise<SendReport> {
  const body = JSON.stringify(payload);
  const results = await Promise.allSettled(
    rows.map((r) => {
      const sub: PushSubscription = { endpoint: r.endpoint, keys: { p256dh: r.p256dh, auth: r.auth } };
      return webpush.sendNotification(sub, body, SEND_OPTIONS);
    }),
  );
  const gone: string[] = [];
  const ok: string[] = [];
  const reasons: string[] = [];
  results.forEach((res, i) => {
    if (res.status === "fulfilled") ok.push(rows[i].endpoint);
    else {
      const code = (res.reason as { statusCode?: number })?.statusCode;
      const message = (res.reason as Error)?.message ?? "";
      reasons.push(failReason(code, message));
      if (code === 404 || code === 410) gone.push(rows[i].endpoint);
      else console.warn("[push] 발송 실패", code ?? "", message.slice(0, 120));
    }
  });
  if (gone.length) await sql()`DELETE FROM admin_push_subscriptions WHERE endpoint = ANY(${gone}::text[])`.catch(() => {});
  if (ok.length) await sql()`UPDATE admin_push_subscriptions SET last_sent_at = now() WHERE endpoint = ANY(${ok}::text[])`.catch(() => {});
  return { sent: ok.length, removed: gone.length, failed: rows.length - ok.length - gone.length, reasons };
}

/** 등록된 모든 관리자 기기로 발송. 절대 throw 하지 않음 */
export async function pushToAdmins(payload: PushPayload) {
  try {
    if (!pushConfigured()) return { sent: 0, skipped: "VAPID 키 미설정" as const };
    await ensureTable();
    await setupVapid();
    const rows = (await sql()`SELECT id::int, endpoint, p256dh, auth FROM admin_push_subscriptions`) as SubRow[];
    if (!rows.length) return { sent: 0 };
    return await sendTo(rows, payload);
  } catch (e) {
    console.warn("[push] 관리자 알림 실패 (주문에는 영향 없음)", (e as Error)?.message);
    return { sent: 0, error: true };
  }
}

/** 기기 하나에만 발송 (알림 켜기 직후 확인 · [테스트 알림 보내기]). 절대 throw 하지 않음 */
export async function pushToOne(endpoint: string, payload: PushPayload): Promise<SendReport> {
  try {
    if (!pushConfigured()) return { sent: 0, removed: 0, failed: 1, reasons: ["서버에 알림 키(VAPID)가 설정되지 않았어요."] };
    await ensureTable();
    await setupVapid();
    const rows = (await sql()`SELECT id::int, endpoint, p256dh, auth FROM admin_push_subscriptions WHERE endpoint = ${endpoint}`) as SubRow[];
    if (!rows.length) return { sent: 0, removed: 0, failed: 1, reasons: ["이 기기는 알림 등록이 안 돼 있어요. [🔔 휴대폰 주문 알림 켜기]를 눌러 주세요."] };
    return await sendTo(rows, payload);
  } catch (e) {
    console.warn("[push] 기기 알림 실패", (e as Error)?.message);
    return { sent: 0, removed: 0, failed: 1, reasons: ["알림을 보내지 못했어요. 잠시 후 다시 시도해 주세요."] };
  }
}

export function newOrderPayload(o: NewOrderAlert): PushPayload {
  return {
    title: PUSH_TITLE,
    body: `[${o.deliveryLabel}] ${o.area}\n${o.amount.toLocaleString()}원 · ${o.menuSummary}`,
    url: "/admin/orders",
    tag: `order-${o.orderNo}`,
  };
}

/** 주문 하나를 요약해 모든 관리자 기기로 발송. 절대 throw 하지 않음 */
export async function notifyAdminsNewOrder(orderNo: string) {
  try {
    if (!pushConfigured()) return;
    const o = await orderAlertByNo(orderNo);
    if (o) await pushToAdmins(newOrderPayload(o));
  } catch (e) {
    console.warn("[push] 새 주문 알림 실패 (주문에는 영향 없음)", (e as Error)?.message);
  }
}

/**
 * 주문 완료 직후 호출: 손님 응답을 먼저 보내고, 그 뒤에(after) 관리자 휴대폰으로 알림.
 * after 를 쓸 수 없는 곳에서 불려도 주문 처리를 막지 않도록 백그라운드로 보냄.
 */
export function scheduleNewOrderPush(orderNo: string) {
  try {
    after(() => notifyAdminsNewOrder(orderNo));
  } catch {
    void notifyAdminsNewOrder(orderNo);
  }
}
