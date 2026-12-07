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

async function sendTo(rows: SubRow[], payload: PushPayload) {
  const body = JSON.stringify(payload);
  const results = await Promise.allSettled(
    rows.map((r) => {
      const sub: PushSubscription = { endpoint: r.endpoint, keys: { p256dh: r.p256dh, auth: r.auth } };
      return webpush.sendNotification(sub, body, { TTL: 6 * 3600, urgency: "high", timeout: 8000 });
    }),
  );
  const gone: string[] = [];
  const ok: string[] = [];
  results.forEach((res, i) => {
    if (res.status === "fulfilled") ok.push(rows[i].endpoint);
    else {
      const code = (res.reason as { statusCode?: number })?.statusCode;
      if (code === 404 || code === 410) gone.push(rows[i].endpoint);
      else console.warn("[push] 발송 실패", code ?? "", (res.reason as Error)?.message?.slice(0, 120));
    }
  });
  if (gone.length) await sql()`DELETE FROM admin_push_subscriptions WHERE endpoint = ANY(${gone}::text[])`.catch(() => {});
  if (ok.length) await sql()`UPDATE admin_push_subscriptions SET last_sent_at = now() WHERE endpoint = ANY(${ok}::text[])`.catch(() => {});
  return { sent: ok.length, removed: gone.length, failed: rows.length - ok.length - gone.length };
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

/** 기기 하나에만 발송 (알림 켜기 직후 "잘 켜졌어요" 확인용). 절대 throw 하지 않음 */
export async function pushToOne(endpoint: string, payload: PushPayload) {
  try {
    if (!pushConfigured()) return { sent: 0 };
    await setupVapid();
    const rows = (await sql()`SELECT id::int, endpoint, p256dh, auth FROM admin_push_subscriptions WHERE endpoint = ${endpoint}`) as SubRow[];
    return await sendTo(rows, payload);
  } catch (e) {
    console.warn("[push] 확인 알림 실패", (e as Error)?.message);
    return { sent: 0, error: true };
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
