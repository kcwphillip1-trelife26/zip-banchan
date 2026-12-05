import { NextResponse } from "next/server";
import { isAdmin } from "@/lib/admin-auth";
import { getCategoryNames } from "@/lib/db";
import { imageIdFromUrl, loadImage } from "@/lib/images";
import { analyzeDishImage } from "@/lib/openai";

/**
 * 반찬 사진 → OpenAI Vision 분석 → 메뉴 입력값 JSON.
 * 요청: { imageUrl: "/api/images/<id>" }  (먼저 /api/admin/upload 로 올린 사진)
 * OPENAI_API_KEY 는 서버에서만 사용되며 응답에 포함되지 않습니다.
 */
export async function POST(req: Request) {
  if (!(await isAdmin())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = (await req.json().catch(() => null)) as { imageUrl?: string } | null;
  const id = imageIdFromUrl(body?.imageUrl);
  if (!id) return NextResponse.json({ error: "먼저 반찬 사진을 올려 주세요." }, { status: 400 });

  const img = await loadImage(id);
  if (!img) return NextResponse.json({ error: "사진을 찾을 수 없습니다." }, { status: 404 });

  try {
    const result = await analyzeDishImage(img.b64, img.mime_type, await getCategoryNames());
    return NextResponse.json(result);
  } catch (err) {
    console.error("[ai/analyze]", err);
    return NextResponse.json(
      { error: "AI 분석에 실패했습니다. 잠시 후 다시 시도하거나 직접 입력해 주세요." },
      { status: 502 }
    );
  }
}
