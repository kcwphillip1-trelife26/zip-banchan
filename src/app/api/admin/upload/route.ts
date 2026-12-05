import { NextResponse } from "next/server";
import { isAdmin } from "@/lib/admin-auth";
import { MAX_IMAGE_BYTES, saveImage, sniffImageType } from "@/lib/images";

/** 관리자 이미지 업로드 (로고·메뉴 사진) → { url: "/api/images/<id>" } */
export async function POST(req: Request) {
  if (!(await isAdmin())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "이미지 파일이 없습니다." }, { status: 400 });
  }
  if (file.size > MAX_IMAGE_BYTES) {
    return NextResponse.json({ error: "사진 용량이 너무 큽니다 (최대 3MB)." }, { status: 413 });
  }

  const buf = Buffer.from(await file.arrayBuffer());
  const mime = sniffImageType(buf);
  if (!mime) {
    return NextResponse.json({ error: "JPG, PNG, WEBP 사진만 올릴 수 있습니다." }, { status: 415 });
  }

  const id = await saveImage(buf, mime);
  return NextResponse.json({ url: `/api/images/${id}` });
}
