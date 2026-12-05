"use client";

import { useActionState } from "react";
import { loginAction, type LoginState } from "../actions";

export default function LoginForm() {
  const [state, formAction, pending] = useActionState<LoginState, FormData>(loginAction, {});

  return (
    <form action={formAction} className="space-y-4">
      <div>
        <label htmlFor="adminId" className="mb-1 block text-sm font-semibold text-ink">
          관리자 아이디
        </label>
        <input
          id="adminId"
          name="adminId"
          autoComplete="username"
          required
          className="w-full rounded-lg border border-line px-4 py-3 outline-none focus:border-brand"
        />
      </div>
      <div>
        <label htmlFor="password" className="mb-1 block text-sm font-semibold text-ink">
          비밀번호
        </label>
        <input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          className="w-full rounded-lg border border-line px-4 py-3 outline-none focus:border-brand"
        />
      </div>

      {state.error && (
        <p role="alert" className="rounded-lg bg-red-50 px-4 py-2 text-sm text-red-600">
          {state.error}
        </p>
      )}

      <button
        type="submit"
        disabled={pending}
        className="w-full rounded-lg bg-brand py-3 font-bold text-white transition hover:bg-brand-hover disabled:opacity-60"
      >
        {pending ? "확인 중..." : "로그인"}
      </button>
    </form>
  );
}
