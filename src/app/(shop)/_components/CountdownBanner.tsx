"use client";

import { useEffect, useState } from "react";
import { deliveryPlan, formatKoreanDate } from "@/lib/delivery";

/** 맨 위 실시간 마감 카운트다운 (서버 렌더 시엔 시간 없이 문구만 → 화면 깜빡임/불일치 방지) */
export default function CountdownBanner({ cutoff }: { cutoff: string }) {
  const [now, setNow] = useState<number | null>(null);

  useEffect(() => {
    const tick = () => setNow(Date.now());
    const first = setTimeout(tick, 0);
    const id = setInterval(tick, 1000);
    return () => {
      clearTimeout(first);
      clearInterval(id);
    };
  }, []);

  const plan = now ? deliveryPlan(cutoff, now) : null;
  const left = plan ? Math.max(0, plan.deadlineMs - now!) : 0;
  const hh = String(Math.floor(left / 3600_000)).padStart(2, "0");
  const mm = String(Math.floor((left % 3600_000) / 60_000)).padStart(2, "0");
  const ss = String(Math.floor((left % 60_000) / 1000)).padStart(2, "0");

  return (
    <div className="bg-brand text-white">
      <div className="mx-auto flex max-w-[1100px] flex-wrap items-center justify-center gap-x-3 gap-y-1 px-4 py-2.5 text-sm">
        <span className="font-bold">
          🌙 {plan && !plan.isTomorrow ? "내일" : "오늘"} {cutoff}까지 주문하면{" "}
          {plan ? `${plan.isTomorrow ? "내일" : "모레"} ${formatKoreanDate(plan.deliveryDate)}` : "내일"} 새벽 6시 도착
        </span>
        <span className="flex items-center gap-1.5 rounded-full bg-black/20 px-3 py-0.5 font-mono text-[15px] font-extrabold tabular-nums">
          ⏰ {plan ? `${hh}:${mm}:${ss}` : "--:--:--"} <span className="font-sans text-xs font-semibold">남음</span>
        </span>
      </div>
    </div>
  );
}
