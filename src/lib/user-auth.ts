import "server-only";
import { randomBytes } from "node:crypto";
import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { sql } from "./db";

/**
 * 손님(회원) 세션. 관리자 세션과 비밀키·쿠키 이름이 모두 달라서
 * 회원 토큰으로는 절대 관리자 화면에 들어갈 수 없습니다.
 */
export const USER_COOKIE = "jb_user_session";
const MAX_AGE = 60 * 60 * 24 * 14; // 14일

function key() {
  const s = process.env.USER_SESSION_SECRET;
  if (!s || s.length < 32) throw new Error("USER_SESSION_SECRET 이 없거나 너무 짧습니다.");
  return new TextEncoder().encode(s);
}

export async function issueUserCookie(userId: number) {
  // sid: 로그인할 때마다 새로 만드는 세션 번호 → 장바구니가 "어느 로그인 때 담은 것인지" 구분하는 데 사용
  const token = await new SignJWT({ role: "user", sid: randomBytes(6).toString("hex") })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(String(userId))
    .setIssuedAt()
    .setExpirationTime(`${MAX_AGE}s`)
    .sign(key());
  (await cookies()).set(USER_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax", // 외부 링크로 들어와도 로그인 유지 (변경 작업은 Server Action 의 Origin 검사로 보호)
    path: "/",
    maxAge: MAX_AGE,
  });
}

export async function clearUserCookie() {
  (await cookies()).delete(USER_COOKIE);
}

async function readSession(): Promise<{ id: number; sid: string } | null> {
  const token = (await cookies()).get(USER_COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, key(), { algorithms: ["HS256"] });
    const id = Number(payload.sub);
    if (payload.role !== "user" || !Number.isInteger(id)) return null;
    return { id, sid: typeof payload.sid === "string" ? payload.sid : String(payload.iat ?? "") };
  } catch {
    return null;
  }
}

export type CurrentUser = {
  id: number;
  login_id: string;
  name: string;
  phone: string;
  postcode: string;
  address: string;
  address_detail: string;
  has_entrance_password: boolean; // 손님 화면에서는 복호화하지 않고 "등록 여부"만 사용
  door_location: string | null;
  emergency_contact_name: string | null;
  emergency_contact_phone: string | null;
  delivery_note: string | null;
  mileage_balance: number;
  session_key: string; // 장바구니 소유자 구분용 (비밀 아님)
};

export async function getCurrentUser(): Promise<CurrentUser | null> {
  const session = await readSession();
  if (!session) return null;
  const id = session.id;
  const rows = (await sql()`
    SELECT id::int, login_id, name, phone, postcode, address, address_detail,
           (entrance_password_enc IS NOT NULL) AS has_entrance_password,
           door_location, emergency_contact_name, emergency_contact_phone, delivery_note, mileage_balance
    FROM users WHERE id = ${id}
  `) as Omit<CurrentUser, "session_key">[];
  return rows[0] ? { ...rows[0], session_key: `u${id}:${session.sid}` } : null;
}

/** 로그인 필요 페이지/액션. next: 로그인 후 돌아올 경로 */
export async function requireUser(next = "/"): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(next)}`);
  return user;
}

/** 오픈 리다이렉트 방지: 우리 사이트 내부 경로만 허용 */
export function safeNext(next: unknown, fallback = "/") {
  return typeof next === "string" && next.startsWith("/") && !next.startsWith("//") && !next.startsWith("/\\")
    ? next
    : fallback;
}
