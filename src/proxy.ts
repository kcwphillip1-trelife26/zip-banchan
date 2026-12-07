import { NextResponse, type NextRequest } from "next/server";
import { ADMIN_COOKIE, verifyAdminToken } from "@/lib/admin-session";

/**
 * /admin, /api/admin, /api/ai/analyze 보호 (/api/ai/recommend 는 손님용 공개) (Next.js 16 proxy 규격).
 * - 로그인 안 된 사용자가 /admin/* 접근 → /admin/login 으로 리다이렉트
 * - 로그인 안 된 사용자가 /api/admin/*, /api/ai/analyze 접근 → 401
 * - 이미 로그인한 관리자가 /admin/login 접근 → /admin 으로 이동
 */
/** 관리자 앱 설치에 필요한 공개 파일 (매니페스트·아이콘) — 브라우저가 쿠키 없이 받아가므로 로그인 검사 제외 */
const PUBLIC_ADMIN_ASSETS = /^\/admin\/(manifest\.webmanifest|push-badge|icon(\/[\w.-]+)?|apple-icon(\/[\w.-]+)?)$/;

export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (PUBLIC_ADMIN_ASSETS.test(pathname)) return NextResponse.next();
  const session = await verifyAdminToken(req.cookies.get(ADMIN_COOKIE)?.value);

  if (pathname === "/admin/login") {
    return session ? NextResponse.redirect(new URL("/admin", req.url)) : NextResponse.next();
  }

  if (!session) {
    if (pathname.startsWith("/api/")) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const loginUrl = new URL("/admin/login", req.url);
    const res = NextResponse.redirect(loginUrl);
    res.cookies.delete(ADMIN_COOKIE); // 만료/위조 쿠키 정리
    return res;
  }

  const res = NextResponse.next();
  res.headers.set("Cache-Control", "no-store");
  res.headers.set("X-Robots-Tag", "noindex, nofollow");
  return res;
}

export const config = {
  matcher: ["/admin", "/admin/:path*", "/api/admin/:path*", "/api/ai/analyze"],
};
