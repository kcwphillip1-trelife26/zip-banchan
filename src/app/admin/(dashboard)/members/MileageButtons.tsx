"use client";

import { useState, useTransition } from "react";
import { approveMileage, rejectMileage } from "../../cms-actions";

export default function MileageButtons({ requestId, name, credit }: { requestId: number; name: string; credit: number }) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; message: string } | null>(null);

  return (
    <div className="flex flex-col items-end gap-1">
      <div className="flex gap-2">
        <button
          disabled={pending}
          onClick={() => {
            if (!confirm(`${name}님에게 ${credit.toLocaleString()}P를 적립할까요?\n입금 확인 후 눌러 주세요.`)) return;
            start(async () => setMsg(await approveMileage(requestId)));
          }}
          className="rounded-xl bg-green-600 px-6 py-3 text-lg font-extrabold text-white hover:bg-green-700 disabled:opacity-50"
        >
          {pending ? "처리 중..." : "✔ 승인"}
        </button>
        <button
          disabled={pending}
          onClick={() => {
            const memo = prompt("거절 사유를 적어 주세요 (선택)", "입금 확인 불가");
            if (memo === null) return;
            start(async () => setMsg(await rejectMileage(requestId, memo)));
          }}
          className="rounded-xl border border-red-200 px-4 py-3 font-bold text-red-500 hover:bg-red-50 disabled:opacity-50"
        >
          거절
        </button>
      </div>
      {msg && <p className={`text-xs ${msg.ok ? "text-green-700" : "text-red-600"}`}>{msg.message}</p>}
    </div>
  );
}
