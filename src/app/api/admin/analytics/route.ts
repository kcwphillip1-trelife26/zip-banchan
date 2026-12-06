/**
 * GET /api/admin/analytics?period=all|30d|7d — 고객·주문 분석 (관리자 전용)
 * proxy.ts 가 1차로 막고, 여기서도 관리자 쿠키를 다시 확인합니다.
 */
import { NextResponse } from "next/server";
import { isAdmin } from "@/lib/admin-auth";
import { getAnalytics, isPeriod } from "@/lib/analytics";

export async function GET(req: Request) {
  if (!(await isAdmin())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const p = new URL(req.url).searchParams.get("period") ?? "all";
  if (!isPeriod(p)) return NextResponse.json({ error: "period 는 all, 30d, 7d 중 하나예요." }, { status: 400 });
  const data = await getAnalytics(p);
  return NextResponse.json(data, { headers: { "Cache-Control": "no-store" } });
}
