import { NextResponse } from "next/server";
import { getSiteSettings } from "@/lib/db";
import { deliveryPlan } from "@/lib/delivery";
import { getDawnWeather } from "@/lib/weather";

/** 다음 새벽배송일 06~09시 날씨 안내. 오류가 나도 항상 200 + { ok:false, alerts:[] } */
export async function GET() {
  try {
    const { order_cutoff_time } = await getSiteSettings();
    const { deliveryDate } = deliveryPlan(order_cutoff_time);
    const weather = await getDawnWeather(deliveryDate);
    return NextResponse.json(weather, { headers: { "Cache-Control": "public, max-age=600" } });
  } catch {
    return NextResponse.json({ ok: false, alerts: [] });
  }
}
