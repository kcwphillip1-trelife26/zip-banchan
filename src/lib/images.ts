import "server-only";
import { sql } from "./db";

export const MAX_IMAGE_BYTES = 3 * 1024 * 1024; // 3MB (브라우저에서 축소 후 업로드)

/** 확장자/Content-Type 을 믿지 않고 파일 앞부분(매직 바이트)으로 실제 형식을 판별. SVG 등은 거부. */
export function sniffImageType(buf: Buffer): "image/jpeg" | "image/png" | "image/webp" | null {
  if (buf.length > 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "image/jpeg";
  if (buf.length > 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])))
    return "image/png";
  if (buf.length > 12 && buf.toString("ascii", 0, 4) === "RIFF" && buf.toString("ascii", 8, 12) === "WEBP")
    return "image/webp";
  return null;
}

export async function saveImage(buf: Buffer, mime: string): Promise<string> {
  const rows = (await sql()`
    INSERT INTO uploaded_images (mime_type, byte_size, data)
    VALUES (${mime}, ${buf.length}, decode(${buf.toString("base64")}, 'base64'))
    RETURNING id
  `) as { id: string }[];
  return rows[0].id;
}

export async function loadImage(id: string) {
  const rows = (await sql()`
    SELECT mime_type, encode(data, 'base64') AS b64 FROM uploaded_images WHERE id = ${id}
  `) as { mime_type: string; b64: string }[];
  return rows[0] ?? null;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (v: string) => UUID_RE.test(v);

/** "/api/images/<uuid>" 형태의 내부 이미지 URL 에서 id 추출 */
export function imageIdFromUrl(url: string | null | undefined): string | null {
  const id = url?.match(/^\/api\/images\/([0-9a-f-]{36})$/i)?.[1];
  return id && isUuid(id) ? id : null;
}
