import "server-only";

/**
 * 주소 → 위도·경도 (카카오 로컬 API, KAKAO_REST_API_KEY 는 서버에서만 사용)
 * 주소검색이 실패하면 키워드검색(구 + 아파트 단지명 → 주소)으로 한 번 더 찾음
 * 캐시: ① 서버 메모리 → ② DB geocode_cache → ③ 카카오 호출 (한 번 찾은 주소는 다시 호출하지 않음)
 * 실패하면 도봉구 방학역 근처 기본 좌표로 대체하고 ok=false 로 표시.
 *   - 실패도 하루 동안 캐시 → 카카오 장애·잘못된 주소로 매번 호출하지 않음
 */
import { sql } from "./db";

export const DEFAULT_CENTER = { lat: 37.666, lng: 127.0436 }; // 도봉구 방학역 (좌표 실패 시 대체 위치)
export const MAP_HOME = { lat: 37.658, lng: 127.04 }; // 방학역·창동역 일대 (주문이 없을 때 지도 중심)
const FAIL_RETRY_MS = 24 * 3600_000;

export type GeoPoint = { lat: number; lng: number; ok: boolean };

const memory = new Map<string, GeoPoint>();

/** "서울 도봉구 방학로 100 (신동아아파트)" → "서울 도봉구 방학로 100" */
export function addressKey(address: string) {
  return address.replace(/\s*\([^)]*\)\s*$/, "").replace(/\s+/g, " ").trim();
}

/** 기본 좌표로 대체할 때 마커가 한 점에 겹치지 않도록 주소마다 살짝(최대 ~300m) 다르게 */
function fallbackPoint(key: string): GeoPoint {
  let h = 0;
  for (const ch of key) h = (h * 31 + ch.charCodeAt(0)) | 0;
  const dx = ((h & 0xff) / 255 - 0.5) * 0.006;
  const dy = (((h >> 8) & 0xff) / 255 - 0.5) * 0.006;
  return { lat: DEFAULT_CENTER.lat + dy, lng: DEFAULT_CENTER.lng + dx, ok: false };
}

export type GeoHint = { gu?: string; complex?: string | null };
type Found = { lat: number; lng: number; source: "address" | "keyword" };

const inKorea = (lat: number, lng: number) => Number.isFinite(lat) && Number.isFinite(lng) && lat > 33 && lat < 39 && lng > 124 && lng < 132;

async function kakao<T>(path: string, query: string): Promise<T | null> {
  const apiKey = process.env.KAKAO_REST_API_KEY;
  if (!apiKey) return null;
  try {
    const res = await fetch(`https://dapi.kakao.com/v2/local/search/${path}.json?query=${encodeURIComponent(query)}&size=5`, {
      headers: { Authorization: `KakaoAK ${apiKey}` },
      signal: AbortSignal.timeout(5000),
      cache: "no-store",
    });
    return res.ok ? ((await res.json()) as T) : null;
  } catch {
    return null;
  }
}

/** ① 주소검색 → ② 키워드검색("구 + 단지명", 그다음 주소) — 아파트·주거시설이고 같은 구에 있는 결과를 우선 */
async function callKakao(key: string, hint: GeoHint): Promise<Found | null> {
  const a = await kakao<{ documents?: { x?: string; y?: string }[] }>("address", key);
  const d = a?.documents?.[0];
  if (d && inKorea(Number(d.y), Number(d.x))) return { lat: Number(d.y), lng: Number(d.x), source: "address" };

  const queries = [hint.complex ? `${hint.gu ?? ""} ${hint.complex}`.trim() : null, key].filter((q): q is string => !!q);
  for (const q of queries) {
    const k = await kakao<{ documents?: { x?: string; y?: string; category_name?: string; address_name?: string; road_address_name?: string }[] }>("keyword", q);
    const docs = (k?.documents ?? []).filter((x) => inKorea(Number(x.y), Number(x.x)));
    const sameGu = hint.gu ? docs.filter((x) => `${x.address_name} ${x.road_address_name}`.includes(hint.gu!)) : docs;
    const pick = sameGu.find((x) => /아파트|주거시설/.test(x.category_name ?? "")) ?? sameGu[0];
    if (pick) return { lat: Number(pick.y), lng: Number(pick.x), source: "keyword" };
  }
  return null;
}

/** 여러 주소를 한 번에 좌표로 (DB 캐시 일괄 조회 → 없는 것만 카카오 동시 4개씩) */
export async function geocodeMany(items: { address: string; hint?: GeoHint }[]): Promise<Map<string, GeoPoint>> {
  const hints = new Map<string, GeoHint>();
  for (const it of items) {
    const k = addressKey(it.address);
    if (k && !hints.has(k)) {
      const complex = it.hint?.complex ?? it.address.match(/\(([^)]+)\)\s*$/)?.[1] ?? null;
      hints.set(k, { gu: it.hint?.gu, complex });
    }
  }
  const keys = [...hints.keys()];
  const out = new Map<string, GeoPoint>();
  const need: string[] = [];
  for (const k of keys) {
    const m = memory.get(k);
    if (m) out.set(k, m);
    else need.push(k);
  }

  if (need.length) {
    const rows = (await sql()`
      SELECT address_key, lat, lng, ok, updated_at FROM geocode_cache WHERE address_key = ANY(${need}::text[])
    `) as { address_key: string; lat: number; lng: number; ok: boolean; updated_at: string }[];
    const fresh = new Set<string>();
    for (const r of rows) {
      if (!r.ok && Date.now() - Date.parse(r.updated_at) > FAIL_RETRY_MS) continue; // 실패 기록은 하루 뒤 다시 시도
      const p = { lat: r.lat, lng: r.lng, ok: r.ok };
      memory.set(r.address_key, p);
      out.set(r.address_key, p);
      fresh.add(r.address_key);
    }
    const toCall = need.filter((k) => !fresh.has(k));
    for (let i = 0; i < toCall.length; i += 4) {
      await Promise.all(
        toCall.slice(i, i + 4).map(async (k) => {
          const found = await callKakao(k, hints.get(k) ?? {});
          const p = found ? { lat: found.lat, lng: found.lng, ok: true } : fallbackPoint(k);
          const source = found?.source ?? "fallback";
          memory.set(k, p);
          out.set(k, p);
          await sql()`
            INSERT INTO geocode_cache (address_key, lat, lng, ok, source) VALUES (${k}, ${p.lat}, ${p.lng}, ${p.ok}, ${source})
            ON CONFLICT (address_key) DO UPDATE SET lat = EXCLUDED.lat, lng = EXCLUDED.lng, ok = EXCLUDED.ok,
              source = EXCLUDED.source, updated_at = now()
          `.catch(() => {}); // 캐시 저장 실패는 지도 표시를 막지 않음
        }),
      );
    }
  }
  return out;
}
