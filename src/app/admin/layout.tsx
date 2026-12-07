import type { Metadata, Viewport } from "next";

/**
 * /admin 전체(로그인 화면 포함) 공통: 손님용 앱 대신 "집반찬 관리자" 앱으로 설치되도록
 * 관리자 매니페스트·아이콘(app/admin/icon.tsx, apple-icon.tsx)·테마색을 씀
 */
export const metadata: Metadata = {
  manifest: "/admin/manifest.webmanifest",
  applicationName: "집반찬 관리자",
  appleWebApp: { capable: true, title: "집반찬 관리자", statusBarStyle: "black" },
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  themeColor: "#111827",
};

export default function AdminRootLayout({ children }: { children: React.ReactNode }) {
  return children;
}
