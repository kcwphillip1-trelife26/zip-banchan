"use client";

import { useState } from "react";

export type BankAccount = { bank_name: string; bank_account_number: string; bank_account_holder: string };

async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // 오래된 브라우저 / http 환경 대비
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(ta);
    return ok;
  }
}

/** 입금 계좌 크게 표시 + 원클릭 복사 */
export default function AccountCopyBox({ account, size = "lg" }: { account: BankAccount; size?: "lg" | "sm" }) {
  const [copied, setCopied] = useState<"ok" | "fail" | null>(null);
  const digits = account.bank_account_number.replace(/[^0-9]/g, "");

  return (
    <div className={`rounded-2xl border-2 border-brand/30 bg-[#FFF4EC] ${size === "lg" ? "p-5" : "p-4"}`}>
      <p className="text-sm font-bold text-sub">
        {account.bank_name} · 예금주 <b className="text-ink">{account.bank_account_holder}</b>
      </p>
      <p className={`mt-1 break-all font-extrabold tracking-wide text-ink tabular-nums ${size === "lg" ? "text-3xl" : "text-xl"}`}>
        {account.bank_account_number}
      </p>
      <button
        type="button"
        onClick={async () => {
          setCopied((await copyText(digits)) ? "ok" : "fail");
          setTimeout(() => setCopied(null), 2500);
        }}
        className={`mt-3 w-full rounded-xl py-3 font-extrabold text-white transition ${copied === "ok" ? "bg-green-600" : "bg-ink hover:bg-black"}`}
      >
        {copied === "ok" ? "✓ 계좌번호가 복사됐어요 (숫자만)" : copied === "fail" ? "복사가 안 됐어요. 길게 눌러 직접 복사해 주세요" : "📋 계좌번호 원클릭 복사"}
      </button>
    </div>
  );
}
