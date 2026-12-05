import "server-only";
import { createHash, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import {
  ADMIN_COOKIE,
  ADMIN_SESSION_MAX_AGE,
  createAdminToken,
  verifyAdminToken,
} from "./admin-session";
import { serverEnv } from "./server-env";

/** 길이 차이로 정보가 새지 않도록 해시 후 상수시간 비교 */
function safeEqual(a: string, b: string) {
  const ha = createHash("sha256").update(a).digest();
  const hb = createHash("sha256").update(b).digest();
  return timingSafeEqual(ha, hb);
}

export function checkAdminCredentials(id: string, password: string) {
  const idOk = safeEqual(id, serverEnv.adminId());
  const pwOk = safeEqual(password, serverEnv.adminPassword());
  return idOk && pwOk;
}

export async function issueAdminCookie() {
  const token = await createAdminToken(serverEnv.adminId());
  (await cookies()).set(ADMIN_COOKIE, token, {
    httpOnly: true, // JS(document.cookie)로 읽을 수 없음
    secure: process.env.NODE_ENV === "production", // 운영(HTTPS)에서만 전송
    sameSite: "strict", // 타 사이트에서 오는 요청에 쿠키 미첨부 (CSRF 방어)
    path: "/",
    maxAge: ADMIN_SESSION_MAX_AGE,
  });
}

export async function clearAdminCookie() {
  (await cookies()).delete(ADMIN_COOKIE);
}

/**
 * 관리자 전용 서버 컴포넌트 / Server Action 맨 앞에서 호출.
 * proxy 가 1차로 막지만, Server Action 은 독립 엔드포인트이므로 반드시 2차 검증합니다.
 */
export async function requireAdmin() {
  const session = await verifyAdminToken((await cookies()).get(ADMIN_COOKIE)?.value);
  if (!session) redirect("/admin/login");
  return session;
}

/** Route Handler 용: 리다이렉트 대신 true/false (호출부에서 401 응답) */
export async function isAdmin() {
  return !!(await verifyAdminToken((await cookies()).get(ADMIN_COOKIE)?.value));
}

/* ---------- 간단한 로그인 시도 제한 (IP 당 10분 5회) ----------
 * 단일 서버 프로세스 메모리 기준입니다. 서버리스(여러 인스턴스) 배포 시에는
 * DB/Redis 기반으로 교체하는 것을 권장합니다. */
const WINDOW_MS = 10 * 60 * 1000;
const MAX_FAILS = 5;
const attempts = new Map<string, { count: number; first: number }>();

export function isRateLimited(key: string) {
  const entry = attempts.get(key);
  if (!entry) return false;
  if (Date.now() - entry.first > WINDOW_MS) {
    attempts.delete(key);
    return false;
  }
  return entry.count >= MAX_FAILS;
}

export function recordFailedLogin(key: string) {
  const entry = attempts.get(key);
  if (!entry || Date.now() - entry.first > WINDOW_MS) {
    attempts.set(key, { count: 1, first: Date.now() });
  } else {
    entry.count += 1;
  }
}

export function resetLoginAttempts(key: string) {
  attempts.delete(key);
}
