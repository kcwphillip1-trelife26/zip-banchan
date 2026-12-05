"use client";

import { useState, useSyncExternalStore } from "react";
import { BANK_LINKS, isMobileUA, type BankLink } from "@/lib/bank-links";

const noop = () => () => {};
/** 모바일 여부 (서버 렌더 때는 PC 로 가정 → 화면 불일치 없음) */
function useIsMobile() {
  return useSyncExternalStore(noop, () => isMobileUA(navigator.userAgent), () => false);
}

/**
 * 모바일: 은행 앱 열기 시도 → 1.5초 안에 앱으로 넘어가지 않으면 "웹으로 열기" 안내
 * PC: 공식 인터넷뱅킹 사이트를 새 창으로
 */
export default function BankShortcuts() {
  const mobile = useIsMobile();
  const [fallback, setFallback] = useState<BankLink | null>(null);

  function openWeb(b: BankLink) {
    window.open(b.web, "_blank", "noopener,noreferrer");
  }

  function openBank(b: BankLink) {
    setFallback(null);
    if (!mobile || !b.app) {
      openWeb(b);
      return;
    }
    let left = false;
    const onHide = () => {
      if (document.visibilityState === "hidden") left = true;
    };
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", onHide);
    window.location.assign(b.app);
    setTimeout(() => {
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", onHide);
      // 앱으로 넘어가지 않았으면(설치 안 됨 등) 웹 열기 버튼을 보여줌
      // (팝업 차단을 피하려고 자동으로 새 창을 띄우지 않고, 손님이 한 번 더 누르게 함)
      if (!left && document.visibilityState === "visible") setFallback(b);
    }, 1500);
  }

  return (
    <div className="space-y-3">
      <p className="text-sm font-bold text-ink">
        {mobile ? "📱 은행 앱 바로가기" : "💻 인터넷뱅킹 바로가기 (새 창)"}
      </p>
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
        {BANK_LINKS.map((b) => (
          <button
            key={b.id}
            type="button"
            onClick={() => openBank(b)}
            className="flex items-center justify-center gap-1.5 rounded-xl border border-line bg-white px-2 py-3 text-sm font-bold text-ink transition hover:-translate-y-0.5 hover:shadow-md"
          >
            <span className="h-3 w-3 shrink-0 rounded-full" style={{ backgroundColor: b.color }} aria-hidden />
            {b.name}
          </button>
        ))}
      </div>
      {fallback && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <span>{fallback.name} 앱이 열리지 않았나요?</span>
          <button type="button" onClick={() => openWeb(fallback)} className="rounded-lg bg-amber-500 px-3 py-1.5 font-bold text-white">
            {fallback.name} 웹사이트 열기 ↗
          </button>
        </div>
      )}
    </div>
  );
}
