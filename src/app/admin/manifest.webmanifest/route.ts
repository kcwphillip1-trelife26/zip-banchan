/**
 * 관리자 전용 PWA 매니페스트 (/admin/manifest.webmanifest)
 * 손님용 앱(id zip-banchan-customer-v1, scope "/")과 id 가 달라 홈 화면에 별개의 앱으로 설치됨 (scope 는 /admin 으로 한정).
 * 설치 화면이 로그인 전에도 읽을 수 있도록 proxy.ts 에서 인증 예외 처리 (가게 정보 없음, 공개돼도 무방)
 */
export const dynamic = "force-static";

export function GET() {
  const manifest = {
    id: "zip-banchan-admin-v1",
    name: "집반찬 관리자",
    short_name: "집반찬 관리자",
    description: "집반찬 사장님 전용 — 새 주문 알림, 새벽배송 주문·메뉴·회원 관리",
    lang: "ko",
    start_url: "/admin?app=admin",
    scope: "/admin",
    display: "standalone",
    orientation: "portrait",
    background_color: "#111827",
    theme_color: "#111827",
    categories: ["business", "productivity"],
    icons: [
      { src: "/admin/icon/192", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/admin/icon/512", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/admin/icon/512", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "새벽배송 주문 관리", url: "/admin/orders", icons: [{ src: "/admin/icon/192", sizes: "192x192" }] },
      { name: "마일리지·회원 관리", url: "/admin/members", icons: [{ src: "/admin/icon/192", sizes: "192x192" }] },
    ],
  };
  return new Response(JSON.stringify(manifest), {
    headers: { "Content-Type": "application/manifest+json; charset=utf-8", "Cache-Control": "public, max-age=3600" },
  });
}
