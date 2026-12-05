import { redirect } from "next/navigation";
import { getCurrentUser, safeNext } from "@/lib/user-auth";
import SignupForm from "./SignupForm";

export const metadata = { title: "회원가입 | 집반찬" };

export default async function SignupPage({ searchParams }: PageProps<"/signup">) {
  if (await getCurrentUser()) redirect("/mypage");
  const { next } = await searchParams;
  return (
    <div className="mx-auto max-w-2xl px-5 py-12">
      <h1 className="text-3xl font-extrabold text-ink">회원가입</h1>
      <p className="mt-2 text-sub">새벽배송에 필요한 정보만 받아요. 공동현관 비밀번호는 암호화해서 안전하게 보관합니다.</p>
      <SignupForm next={typeof next === "string" ? safeNext(next, "") : ""} />
    </div>
  );
}
