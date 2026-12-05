import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "집반찬 - 매일 아침 따뜻하게 올려지는 우리 가족 반찬",
  description: "밤에 주문하면 다음 날 새벽 6~9시 집 앞으로 배송되는 수제 반찬 새벽배송",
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
