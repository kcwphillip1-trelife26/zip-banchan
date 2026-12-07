/**
 * 관리자 휴대폰 주문 알림 구독 (관리자 쿠키 필수 — proxy.ts 1차 + 여기서 2차 확인)
 * GET    → { configured, publicKey }      알림 켜기 전에 서버 키 확인
 * POST   { endpoint, keys:{p256dh,auth}, silent? } → DB 저장 후 그 기기로 "알림이 켜졌어요" 확인 알림 발송
 *                                          (silent: 이미 켜 둔 기기를 다시 등록할 때는 확인 알림 생략)
 * DELETE { endpoint }                     → 이 기기 알림 끄기
 * PUT    { endpoint }                     → 이 기기가 DB 에 등록돼 있는지 { subscribed }
 * PATCH  { endpoint }                     → [테스트 알림 보내기]: 이 기기로 테스트 푸시 1건 → { ok, message }
 */
import { NextResponse } from "next/server";
import { z } from "zod";
import { isAdmin } from "@/lib/admin-auth";
import { deleteSubscription, hasSubscription, pushConfigured, pushToOne, saveSubscription, vapidPublicKey } from "@/lib/push";

const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });

const endpoint = z.string().url().startsWith("https://").max(1000);
const subSchema = z.object({
  endpoint,
  keys: z.object({ p256dh: z.string().min(20).max(200), auth: z.string().min(8).max(100) }),
  silent: z.boolean().optional(),
});

/** 다른 사이트에서 보낸 요청 차단 (CSRF) */
function sameOrigin(req: Request) {
  const origin = req.headers.get("origin");
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  return !!origin && !!host && new URL(origin).host === host;
}

async function guard(req: Request, checkOrigin = true) {
  if (!(await isAdmin())) return json({ ok: false, message: "관리자 로그인이 필요해요." }, 401);
  if (checkOrigin && !sameOrigin(req)) return json({ ok: false, message: "잘못된 요청이에요." }, 403);
  return null;
}

export async function GET(req: Request) {
  const denied = await guard(req, false);
  if (denied) return denied;
  return json({ ok: true, configured: pushConfigured(), publicKey: pushConfigured() ? vapidPublicKey() : null });
}

export async function POST(req: Request) {
  const denied = await guard(req);
  if (denied) return denied;
  if (!pushConfigured()) {
    return json({ ok: false, message: "서버에 알림 키(VAPID)가 설정되지 않았어요. Vercel 환경변수를 확인해 주세요." }, 503);
  }
  const parsed = subSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return json({ ok: false, message: "알림 구독 정보가 올바르지 않아요." }, 400);
  try {
    await saveSubscription(parsed.data, req.headers.get("user-agent"));
  } catch (e) {
    console.error("[push] 구독 저장 실패", (e as Error)?.message);
    return json({ ok: false, message: "알림 기기를 저장하지 못했어요. 잠시 후 다시 시도해 주세요." }, 500);
  }
  if (parsed.data.silent) return json({ ok: true, message: "휴대폰 주문 알림이 켜져 있어요.", testSent: false });
  const r = await pushToOne(parsed.data.endpoint, {
    title: "🔔 집반찬 주문 알림이 켜졌어요 (테스트)",
    body: "이 알림이 상단 배너로 보이면 성공! 이제 손님이 결제를 마치면 잠금화면에도 바로 알려 드려요.",
    url: "/admin/orders",
    tag: "push-welcome",
  });
  return json({
    ok: true,
    message: r.sent > 0 ? "휴대폰 주문 알림을 켰어요! 테스트 알림을 보냈으니 상단 배너를 확인해 주세요." : `알림 기기는 저장했지만 확인 알림을 보내지 못했어요. ${r.reasons[0] ?? ""}`,
    testSent: r.sent > 0,
  });
}

export async function PATCH(req: Request) {
  const denied = await guard(req);
  if (denied) return denied;
  const parsed = z.object({ endpoint }).safeParse(await req.json().catch(() => null));
  if (!parsed.success) return json({ ok: false, message: "잘못된 요청이에요." }, 400);
  const now = new Date().toLocaleTimeString("ko-KR", { timeZone: "Asia/Seoul", hour: "2-digit", minute: "2-digit", second: "2-digit" });
  const r = await pushToOne(parsed.data.endpoint, {
    title: "🛎️ 집반찬 테스트 알림",
    body: `${now} 테스트 — 이 알림이 잠금화면에 보이면 새 주문 알림도 똑같이 와요.`,
    url: "/admin/orders",
    tag: "push-test",
  });
  if (r.sent > 0) return json({ ok: true, message: "테스트 알림을 보냈어요. 휴대폰 알림바(잠금화면)를 확인해 주세요." });
  return json({ ok: false, message: r.reasons[0] ?? "테스트 알림을 보내지 못했어요.", expired: r.removed > 0 }, 502);
}

export async function PUT(req: Request) {
  const denied = await guard(req);
  if (denied) return denied;
  const parsed = z.object({ endpoint }).safeParse(await req.json().catch(() => null));
  if (!parsed.success) return json({ ok: false, message: "잘못된 요청이에요." }, 400);
  return json({ ok: true, subscribed: await hasSubscription(parsed.data.endpoint).catch(() => false) });
}

export async function DELETE(req: Request) {
  const denied = await guard(req);
  if (denied) return denied;
  const parsed = z.object({ endpoint }).safeParse(await req.json().catch(() => null));
  if (!parsed.success) return json({ ok: false, message: "잘못된 요청이에요." }, 400);
  await deleteSubscription(parsed.data.endpoint).catch(() => {});
  return json({ ok: true, message: "이 기기의 주문 알림을 껐어요." });
}
