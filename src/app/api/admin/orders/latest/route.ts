/**
 * GET /api/admin/orders/latest?after=<주문 id>  (관리자 전용, 관리자 화면이 7초마다 호출)
 * - after 없음 → 지금 가장 최근 결제 완료 주문 id 만 알려줌 (기준점, 알림 없음)
 * - after 있음 → 그 뒤로 새로 결제 완료된 주문 요약 목록 (오래된 순, 최대 10개)
 */
import { NextResponse } from "next/server";
import { isAdmin } from "@/lib/admin-auth";
import { latestPaidOrderId, paidOrdersAfter } from "@/lib/new-orders";

export async function GET(req: Request) {
  if (!(await isAdmin())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const raw = new URL(req.url).searchParams.get("after");
  const after = raw && /^\d{1,15}$/.test(raw) ? Number(raw) : null;
  const orders = after === null ? [] : await paidOrdersAfter(after);
  const latestId = orders.length ? orders[orders.length - 1].id : after ?? (await latestPaidOrderId());
  return NextResponse.json({ latestId, orders }, { headers: { "Cache-Control": "no-store" } });
}
