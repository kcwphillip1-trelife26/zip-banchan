import type { MetadataRoute } from "next";

/** PWA 매니페스트 → 스마트폰 "홈 화면에 추가" 시 앱처럼 실행 (/manifest.webmanifest) */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "집반찬 - 방학역 로컬 새벽배송",
    short_name: "집반찬",
    description: "밤에 주문하면 다음 날 새벽 6~9시 집 앞으로 오는 방학역 동네 수제 반찬",
    lang: "ko",
    start_url: "/",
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
