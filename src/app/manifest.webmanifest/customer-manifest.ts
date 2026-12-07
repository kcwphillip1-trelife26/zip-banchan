import type { MetadataRoute } from "next";

/**
 * 손님용 '집반찬' 앱 매니페스트 내용 (/manifest.webmanifest — route.ts 가 내려줌)
 * 관리자 '집반찬 관리자' 앱(id zip-banchan-admin-v1, scope /admin)과 id 가 달라 홈 화면에 별개의 앱 2개로 설치됨.
 */
export function customerManifest(): MetadataRoute.Manifest {
  return {
    id: "zip-banchan-customer-v1",
    name: "집반찬",
    short_name: "집반찬",
    description: "밤에 주문하면 다음 날 새벽 6~9시 집 앞으로 오는 방학역 동네 수제 반찬",
    lang: "ko",
    start_url: "/?app=customer",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#ffffff",
    theme_color: "#ea580c",
    categories: ["food", "shopping"],
    icons: [
      { src: "/icon/192", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon/512", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icon/512", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "오늘의 반찬", url: "/#menu", icons: [{ src: "/icon/192", sizes: "192x192" }] },
      { name: "장바구니", url: "/cart", icons: [{ src: "/icon/192", sizes: "192x192" }] },
      { name: "마이페이지", url: "/mypage", icons: [{ src: "/icon/192", sizes: "192x192" }] },
    ],
  };
}
