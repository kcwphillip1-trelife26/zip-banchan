import { NextResponse } from "next/server";
import { clientIp, hit } from "@/lib/rate-limit";
import { recommend } from "@/lib/recommend";

/**
 * 손님용 AI 반찬 추천 (로그인 없이 사용 가능).
 * 비용 보호: IP 당 1분 6회, 질문 200자 제한.
 */
export async function POST(req: Request) {
  if (!hit(`rec:${await clientIp()}`, 6, 60_000)) {
    return NextResponse.json({ error: "잠시 후 다시 물어봐 주세요. (1분에 6번까지)" }, { status: 429 });
  }
  const body = (await req.json().catch(() => null)) as { question?: unknown } | null;
  const question = typeof body?.question === "string" ? body.question.trim() : "";
  if (question.length < 2) return NextResponse.json({ error: "어떤 반찬을 원하시는지 적어 주세요." }, { status: 400 });
  if (question.length > 200) return NextResponse.json({ error: "200자 이내로 적어 주세요." }, { status: 400 });

  try {
    return NextResponse.json(await recommend(question));
  } catch (err) {
    console.error("[ai/recommend]", err instanceof Error ? err.message : err);
    return NextResponse.json({ error: "AI 추천이 잠시 어려워요. 잠시 후 다시 시도해 주세요." }, { status: 502 });
  }
}
