/**
 * 관리자 세션 토큰 (서명된 JWT, HS256).
 * proxy.ts 와 서버 컴포넌트 양쪽에서 쓰입니다.
 * 클라이언트 컴포넌트에서는 import 하지 마세요 (비밀키가 없어 동작하지 않음).
 */
import { SignJWT, jwtVerify } from "jose";

export const ADMIN_COOKIE = "jb_admin_session";
export const ADMIN_SESSION_MAX_AGE = 60 * 60 * 8; // 8시간

function secretKey() {
  const secret = process.env.ADMIN_SESSION_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error("ADMIN_SESSION_SECRET 이 없거나 너무 짧습니다(32자 이상).");
  }
  return new TextEncoder().encode(secret);
}

export async function createAdminToken(adminId: string) {
  return new SignJWT({ role: "admin" })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(adminId)
    .setIssuedAt()
    .setExpirationTime(`${ADMIN_SESSION_MAX_AGE}s`)
    .sign(secretKey());
}

export async function verifyAdminToken(token: string | undefined) {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secretKey(), { algorithms: ["HS256"] });
    return payload.role === "admin" ? payload : null;
  } catch {
    return null;
  }
}
