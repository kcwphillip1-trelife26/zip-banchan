import { redirect } from "next/navigation";
import { getCurrentUser, safeNext } from "@/lib/user-auth";
import LoginForm from "./LoginForm";

export const metadata = { title: "로그인 | 집반찬" };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { next } = await searchParams;
  const dest = typeof next === "string" ? safeNext(next, "/") : "/";
  if (await getCurrentUser()) redirect(dest);
  return (
    <div className="mx-auto max-w-md px-5 py-16">
      <h1 className="text-center text-3xl font-extrabold text-ink">로그인</h1>
      <p className="mt-2 text-center text-sub">오늘 밤 주문하고, 내일 새벽에 받아보세요.</p>
      <LoginForm next={dest} />
    </div>
  );
}
