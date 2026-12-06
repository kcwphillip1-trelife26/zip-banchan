/**
 * 예전 회원·주문 주소에 법정동(bname) 채우기 — 고객·주문 분석의 "동별 주문" 집계용.
 * 새 가입자는 카카오 우편번호에서 바로 저장되므로, 이 스크립트는 그 전에 쌓인 데이터만 대상입니다.
 *
 *   npm run db:backfill-dong
 *
 * 카카오 로컬 주소검색 API(.env 의 KAKAO_REST_API_KEY)를 서버에서만 호출합니다.
 */
import { neon } from "@neondatabase/serverless";

const sql = neon(process.env.DATABASE_URL!);
const KEY = process.env.KAKAO_REST_API_KEY;

type KakaoDoc = { address?: { region_3depth_name?: string } | null; road_address?: { region_3depth_name?: string } | null };

async function lookup(address: string): Promise<string | null> {
  const q = address.replace(/\s*\([^)]*\)\s*$/, "").trim(); // 끝의 "(아파트명)" 제거
  const res = await fetch(`https://dapi.kakao.com/v2/local/search/address.json?query=${encodeURIComponent(q)}`, {
    headers: { Authorization: `KakaoAK ${KEY}` },
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error(`카카오 주소검색 실패 (HTTP ${res.status})`);
  const doc = ((await res.json()) as { documents?: KakaoDoc[] }).documents?.[0];
  const dong = doc?.address?.region_3depth_name || doc?.road_address?.region_3depth_name || "";
  return /^[가-힣0-9.·]{1,30}$/.test(dong) ? dong : null;
}

async function main() {
  if (!KEY) throw new Error("KAKAO_REST_API_KEY 가 .env 에 없습니다.");
  const rows = (await sql`
    SELECT DISTINCT address FROM (
      SELECT address FROM users WHERE bname IS NULL
      UNION SELECT address FROM orders WHERE bname IS NULL
    ) a
  `) as { address: string }[];
  console.log(`동 정보가 없는 주소 ${rows.length}개`);
  let filled = 0;
  for (const { address } of rows) {
    try {
      const dong = await lookup(address);
      if (!dong) {
        console.log(`  - 찾지 못함: ${address}`);
        continue;
      }
      await sql`UPDATE users  SET bname = ${dong} WHERE bname IS NULL AND address = ${address}`;
      await sql`UPDATE orders SET bname = ${dong} WHERE bname IS NULL AND address = ${address}`;
      filled++;
      console.log(`  ✓ ${address} → ${dong}`);
    } catch (e) {
      console.log(`  ! ${address}: ${(e as Error).message}`);
    }
  }
  console.log(`✔ ${filled}/${rows.length}개 주소에 동 정보를 채웠어요.`);
}

main().catch((e) => {
  console.error("✖", e.message);
  process.exit(1);
});
