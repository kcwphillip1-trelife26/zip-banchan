/**
 * GET /api/admin/order-map?period=daily|weekly|monthly|all&delivery=all|dawn
 * 아파트·상권별 주문 현황 (관리자 전용). 좌표는 서버에서 카카오 주소검색 + 캐시로 변환.
 */
import { NextResponse } from "next/server";
import { isAdmin } from "@/lib/admin-auth";
import { getOrderMap, isMapPeriod } from "@/lib/order-map";

export async function GET(req: Request) {
  if (!(await isAdmin())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const sp = new URL(req.url).searchParams;
  const period = sp.get("period") ?? "weekly";
  const delivery = sp.get("delivery") ?? "all";
  if (!isMapPeriod(period)) return NextResponse.json({ error: "period 는 daily, weekly, monthly, all 중 하나예요." }, { status: 400 });
  if (delivery !== "all" && delivery !== "dawn") return NextResponse.json({ error: "delivery 는 all 또는 dawn 이에요." }, { status: 400 });
  return NextResponse.json(await getOrderMap(period, delivery), { headers: { "Cache-Control": "no-store" } });
}
