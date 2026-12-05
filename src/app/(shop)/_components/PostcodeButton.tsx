"use client";

import Script from "next/script";
import { useState } from "react";

/** 카카오(다음) 우편번호 서비스 — API 키 불필요 */
type PostcodeData = {
  zonecode: string;
  roadAddress: string;
  jibunAddress: string;
  sigungu: string;
  bname: string;
  buildingName: string;
};
declare global {
  interface Window {
    daum?: { Postcode: new (opts: { oncomplete: (d: PostcodeData) => void }) => { open: () => void } };
  }
}

export type PickedAddress = { postcode: string; address: string; sigungu: string; bname: string };

export default function PostcodeButton({
  onPick,
  label = "🔍 우편번호 찾기",
  className = "",
}: {
  onPick: (a: PickedAddress) => void;
  label?: string;
  className?: string;
}) {
  const [ready, setReady] = useState(false);

  return (
    <>
      <Script
        src="https://t1.daumcdn.net/mapjsapi/bundle/postcode/prod/postcode.v2.js"
        strategy="afterInteractive"
        onReady={() => setReady(true)}
      />
      <button
        type="button"
        disabled={!ready}
        onClick={() =>
          window.daum &&
          new window.daum.Postcode({
            oncomplete: (d) =>
              onPick({
                postcode: d.zonecode,
                address: (d.roadAddress || d.jibunAddress) + (d.buildingName ? ` (${d.buildingName})` : ""),
                sigungu: d.sigungu,
                bname: d.bname,
              }),
          }).open()
        }
        className={`shrink-0 rounded-lg bg-ink px-4 py-3 font-bold text-white hover:bg-black disabled:opacity-50 ${className}`}
      >
        {ready ? label : "불러오는 중..."}
      </button>
    </>
  );
}
