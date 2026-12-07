import type { MetadataRoute } from "next";

/**
 * 손님용 PWA 매니페스트 (/manifest.webmanifest)
 * 관리자 앱(/admin/manifest.webmanifest, id "/admin?app=admin")과 id 가 달라 휴대폰에 서로 다른 앱으로 설치됨.
 * /admin 화면에는 이 매니페스트가 연결되지 않음 (src/app/admin/layout.tsx 가 관리자 매니페스트로 덮어씀)
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/?app=customer",
    name: "집반찬",
    short_name: "집반찬",
    description: "밤에 주문하면 다음 날 새벽 6~9시 집 앞으로 오는 방학역 동네 수제 반찬",
    lang: "ko",
    start_url: "/?source=pwa",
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
