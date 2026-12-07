/**
 * 손님용 PWA 매니페스트 (/manifest.webmanifest)
 * app/manifest.ts(파일 규칙)는 모든 페이지 — /admin 포함 — 에 <link rel="manifest"> 를 자동으로 넣기 때문에 쓰지 않고,
 * 주소만 이 route 로 제공한 뒤 손님 화면 레이아웃(app/(shop)/layout.tsx)에서만 연결함.
 * → 관리자 화면에는 손님 매니페스트 링크가 아예 없음 (관리자 화면은 /admin/manifest.webmanifest 만)
 */
import { customerManifest } from "./customer-manifest";

export const dynamic = "force-static";

export function GET() {
  return new Response(JSON.stringify(customerManifest()), {
    headers: { "Content-Type": "application/manifest+json; charset=utf-8", "Cache-Control": "public, max-age=3600" },
  });
}
