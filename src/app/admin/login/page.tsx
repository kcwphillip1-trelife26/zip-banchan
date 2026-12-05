import type { Metadata } from "next";
import Link from "next/link";
import LoginForm from "./LoginForm";

export const metadata: Metadata = {
  title: "관리자 로그인 | 집반찬 CMS",
  robots: { index: false, follow: false },
};

export default function AdminLoginPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-ink px-4">
      <div className="w-full max-w-sm rounded-2xl bg-white p-8 shadow-xl">
        <div className="mb-6 text-center">
          <div className="text-4xl">🍱</div>
          <h1 className="mt-2 text-xl font-extrabold text-ink">집반찬 관리자 센터</h1>
          <p className="mt-1 text-sm text-sub">관리자 계정으로만 접근할 수 있습니다.</p>
        </div>
        <LoginForm />
        <Link href="/" className="mt-6 block text-center text-xs text-sub hover:text-brand">
          ← 쇼핑몰로 돌아가기
        </Link>
      </div>
    </main>
  );
}
