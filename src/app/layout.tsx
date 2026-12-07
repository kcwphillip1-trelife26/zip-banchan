import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "집반찬 - 매일 아침 따뜻하게 올려지는 우리 가족 반찬",
  description: "밤에 주문하면 다음 날 새벽 6~9시 집 앞으로 배송되는 수제 반찬 새벽배송",
  // 앱 매니페스트·홈 화면 앱 이름은 여기(전역)에 두지 않음 — 손님 화면은 (shop)/layout.tsx, 관리자 화면은 admin/layout.tsx 가 각각 연결
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  themeColor: "#ea580c", // 안드로이드 주소창·앱 상단 색
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ko" className="h-full antialiased">
      <head>
        <link
          rel="stylesheet"
          crossOrigin="anonymous"
          href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/static/pretendard.min.css"
        />
      </head>
      <body className="flex min-h-full flex-col">{children}</body>
    </html>
  );
}
