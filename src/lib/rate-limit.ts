import "server-only";
import { headers } from "next/headers";

/**
 * 간단한 메모리 기반 요청 제한 (단일 서버 프로세스 기준).
 * 서버리스 다중 인스턴스 배포 시에는 DB/Redis 기반으로 교체를 권장합니다.
 */
const buckets = new Map<string, { count: number; first: number }>();

export function hit(key: string, max: number, windowMs: number): boolean {
  const now = Date.now();
  const b = buckets.get(key);
  if (!b || now - b.first > windowMs) {
    buckets.set(key, { count: 1, first: now });
    return true;
  }
  b.count += 1;
  return b.count <= max;
}

export function reset(key: string) {
  buckets.delete(key);
}

export async function clientIp() {
  const h = await headers();
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "local";
}
