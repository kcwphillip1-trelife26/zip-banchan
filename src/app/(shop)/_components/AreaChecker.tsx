"use client";

import { useState } from "react";
import { isDeliverableAddress } from "@/lib/delivery";
import PostcodeButton, { type PickedAddress } from "./PostcodeButton";

/** [컬리 스타일] 우리 집도 새벽배송 되나요? */
export default function AreaChecker({ title, desc }: { title: string; desc: string }) {
  const [picked, setPicked] = useState<PickedAddress | null>(null);
  const ok = picked ? isDeliverableAddress(picked.address) : null;

  return (
    <section className="mx-auto max-w-[1100px] px-5">
      <div className="flex flex-col gap-5 rounded-3xl bg-[#F3EEFF] p-7 md:flex-row md:items-center md:justify-between">
        <div>
          <p className="text-sm font-bold text-violet-700">🚇 방학역 반찬가게의 새벽배송</p>
          <h2 className="mt-1 text-xl font-extrabold text-ink">{title}</h2>
          {desc && <p className="mt-1 text-sm text-sub">{desc}</p>}
          {picked && (
            <p className={`mt-3 rounded-xl px-4 py-3 text-sm font-bold ${ok ? "bg-green-100 text-green-800" : "bg-red-50 text-red-600"}`}>
              {ok ? "🎉 새벽배송 가능 지역이에요! " : "😢 아직 새벽배송 지역이 아니에요. "}
              <span className="font-normal">
                [{picked.postcode}] {picked.address}
              </span>
            </p>
          )}
        </div>
        <PostcodeButton onPick={setPicked} label="📮 우편번호로 확인하기" className="bg-violet-700 px-6 hover:bg-violet-800" />
      </div>
    </section>
  );
}
