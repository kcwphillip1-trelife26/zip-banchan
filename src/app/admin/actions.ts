"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import {
  checkAdminCredentials,
  clearAdminCookie,
  isRateLimited,
  issueAdminCookie,
  recordFailedLogin,
  resetLoginAttempts,
} from "@/lib/admin-auth";

export type LoginState = { error?: string };

export async function loginAction(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const id = String(formData.get("adminId") ?? "").trim();
  const password = String(formData.get("password") ?? "");

  const h = await headers();
  const ip = h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "local";

  if (isRateLimited(ip)) {
    return { error: "로그인 시도가 너무 많습니다. 10분 후 다시 시도해 주세요." };
  }
  if (!id || !password) {
    return { error: "아이디와 비밀번호를 입력해 주세요." };
  }
  if (!checkAdminCredentials(id, password)) {
    recordFailedLogin(ip);
    return { error: "아이디 또는 비밀번호가 올바르지 않습니다." };
  }

  resetLoginAttempts(ip);
  await issueAdminCookie();
  redirect("/admin");
}

export async function logoutAction() {
  await clearAdminCookie();
  redirect("/admin/login");
}
