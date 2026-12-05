/**
 * POST /api/payments/confirm  { paymentKey, orderId, amount }
 * 토스 결제창에서 돌아온 값을 검증하고, TOSS_SECRET_KEY 로 승인 API 를 호출한 뒤에만 주문 저장 / 마일리지 적립.
 */
import { NextResponse } from "next/server";
import { z } from "zod";
import { confirmPayment } from "@/lib/payments";
import { hit } from "@/lib/rate-limit";
import { getCurrentUser } from "@/lib/user-auth";

const bodySchema = z.object({
  paymentKey: z.string().min(1).max(200),
  orderId: z.string().regex(/^[A-Za-z0-9_-]{6,64}$/),
  amount: z.number().int().positive().max(100_000_000),
});

const json = (body: unknown, status = 200) =>
  NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });

export async function POST(req: Request) {
  // 다른 사이트에서 보낸 요청 차단 (CSRF)
  const origin = req.headers.get("origin");
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  if (!origin || !host || new URL(origin).host !== host) return json({ ok: false, message: "잘못된 요청이에요." }, 403);

  const user = await getCurrentUser();
  if (!user) return json({ ok: false, message: "로그인이 필요해요." }, 401);
  if (!hit(`pay-confirm:${user.id}`, 20, 60_000)) return json({ ok: false, message: "요청이 너무 많아요. 잠시 후 다시 시도해 주세요." }, 429);

  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return json({ ok: false, message: "결제 정보가 올바르지 않아요." }, 400);

  const r = await confirmPayment(user, parsed.data);
  if (!r.ok) return json({ ok: false, message: r.message, retry: r.retry ?? false }, r.status);
  return json(r);
}
