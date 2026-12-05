"use client";

import Link from "next/link";
import { useActionState } from "react";
import { loginAction, type FormResult } from "../user-actions";
import { inputCls } from "../signup/SignupForm";

export default function LoginForm({ next }: { next: string }) {
  const [result, action, pending] = useActionState<FormResult | null, FormData>(loginAction, null);
  return (
    <form action={action} className="mt-8 space-y-4">
      <input type="hidden" name="next" value={next} />
      <input name="login_id" defaultValue={result?.fields?.login_id} autoComplete="username" placeholder="아이디" className={inputCls} required />
      <input name="password" type="password" autoComplete="current-password" placeholder="비밀번호" className={inputCls} required />
      {result && !result.ok && <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm font-semibold text-red-600">⚠️ {result.message}</p>}
      <button disabled={pending} className="w-full rounded-2xl bg-brand py-4 text-lg font-extrabold text-white hover:bg-brand-hover disabled:opacity-60">
        {pending ? "확인 중..." : "로그인"}
      </button>
      <p className="text-center text-sm text-sub">
        아직 회원이 아니신가요?{" "}
        <Link href={`/signup${next !== "/" ? `?next=${encodeURIComponent(next)}` : ""}`} className="font-bold text-brand">
          회원가입
        </Link>
      </p>
    </form>
  );
}
