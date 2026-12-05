import { isUuid, loadImage } from "@/lib/images";

/** 업로드된 이미지 공개 제공. id 가 바뀌지 않는 한 내용도 바뀌지 않으므로 길게 캐시. */
export async function GET(_req: Request, ctx: RouteContext<"/api/images/[id]">) {
  const { id } = await ctx.params;
  if (!isUuid(id)) return new Response("Not found", { status: 404 });

  const img = await loadImage(id);
  if (!img) return new Response("Not found", { status: 404 });

  return new Response(Buffer.from(img.b64, "base64"), {
    headers: {
      "Content-Type": img.mime_type,
      "Cache-Control": "public, max-age=31536000, immutable",
      "Content-Security-Policy": "default-src 'none'",
    },
  });
}
