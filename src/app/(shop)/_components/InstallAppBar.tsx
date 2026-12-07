"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
import { isPaymentPath } from "./AiCurator";

/**
 * 📲 스마트폰 홈 화면에 앱 설치하기 (PWA)
 * - 모바일에서만, 아직 설치(앱으로 실행)하지 않았을 때만, 닫으면 이번 접속(세션) 동안 다시 안 뜸
 * - 안드로이드(크롬·삼성 인터넷): beforeinstallprompt 를 받아두었다가 [바로 설치] → 브라우저 설치 팝업
 * - 아이폰(사파리): [설치 방법 보기] → 공유(□↑) → 홈 화면에 추가 안내
 */

type InstallPromptEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };
type Platform = "ios" | "android" | "other";

const DISMISS_KEY = "jb_install_dismissed";
const noop = () => () => {};

function readEnv(): string {
  const ua = navigator.userAgent;
  // iPadOS 는 데스크톱 사파리처럼 보이므로 터치 지원으로 구분
  const ios = /iPhone|iPad|iPod/i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  const platform: Platform = ios ? "ios" : /Android/i.test(ua) ? "android" : "other";
  const standalone =
    window.matchMedia?.("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
  let dismissed = false;
  try {
    dismissed = sessionStorage.getItem(DISMISS_KEY) === "1";
  } catch {
    /* 사파리 개인정보 보호 모드 등 */
  }
  return `${platform}|${standalone ? 1 : 0}|${dismissed ? 1 : 0}|${/CriOS|FxiOS|EdgiOS|KAKAOTALK|NAVER|Instagram|FBAN/i.test(ua) ? 1 : 0}`;
}

export default function InstallAppBar() {
  // 서버 렌더 때는 "보이지 않음" → 화면 불일치 없음
  const env = useSyncExternalStore(noop, readEnv, () => "other|0|1|0");
  const [platform, standalone, dismissedBefore, inAppOrOtherBrowser] = env.split("|") as [Platform, string, string, string];
  const [closed, setClosed] = useState(false);
  const [installed, setInstalled] = useState(false);
  const [deferred, setDeferred] = useState<InstallPromptEvent | null>(null);
  const [guideOpen, setGuideOpen] = useState(false);
  const bar = useRef<HTMLDivElement>(null);
  const onPaymentPage = isPaymentPath(usePathname()); // 주문·결제 중에는 결제 버튼을 가리지 않도록 숨김

  const visible = !onPaymentPage && (platform === "ios" || platform === "android") && standalone === "0" && dismissedBefore === "0" && !closed && !installed;

  // 서비스 워커 등록 (안드로이드 설치 조건) + 설치 이벤트 받기
  useEffect(() => {
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" }).catch(() => {});
    // 손님용 앱으로 실행된 창이면 기록 → 이 창에서 /admin 을 열면 관리자 앱이 아니라고 안내할 수 있음
    try {
      const sa = window.matchMedia?.("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
      if (sa && !sessionStorage.getItem("jb_launch")) sessionStorage.setItem("jb_launch", "customer");
    } catch {
      /* 무시 */
    }
    const onPrompt = (e: Event) => {
      e.preventDefault(); // 브라우저 기본 미니 배너 대신 우리 버튼으로
      setDeferred(e as InstallPromptEvent);
    };
    const onInstalled = () => setInstalled(true);
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  // 바가 떠 있는 동안 AI 버튼 등 하단 고정 요소가 가려지지 않도록 높이를 CSS 변수로 알려줌
  useEffect(() => {
    const root = document.documentElement;
    if (!visible || !bar.current) {
      root.style.removeProperty("--install-bar-h");
      return;
    }
    const el = bar.current;
    const set = () => root.style.setProperty("--install-bar-h", `${el.offsetHeight + 12}px`);
    set();
    const ro = new ResizeObserver(set);
    ro.observe(el);
    return () => {
      ro.disconnect();
      root.style.removeProperty("--install-bar-h");
    };
  }, [visible]);

  function dismiss() {
    try {
      sessionStorage.setItem(DISMISS_KEY, "1");
    } catch {
      /* 무시 */
    }
    setClosed(true);
    setGuideOpen(false);
  }

  async function install() {
    if (!deferred) return setGuideOpen(true);
    await deferred.prompt();
    const { outcome } = await deferred.userChoice;
    setDeferred(null); // 한 번 쓴 이벤트는 다시 못 씀
    if (outcome === "accepted") setInstalled(true);
  }

  if (!visible) return null;

  return (
    <>
      <div
        ref={bar}
        role="region"
        aria-label="앱 설치 안내"
        className="fixed inset-x-3 bottom-3 z-[55] flex items-center gap-3 rounded-2xl bg-ink/95 p-3 pl-4 text-white shadow-2xl backdrop-blur"
        style={{ paddingBottom: "max(0.75rem, env(safe-area-inset-bottom))" }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/icon/192" alt="" width={40} height={40} className="h-10 w-10 shrink-0 rounded-xl" />
        <p className="min-w-0 flex-1 text-sm font-bold leading-snug">
          📲 스마트폰 홈 화면에 <span className="text-orange-300">집반찬 앱</span> 설치하기
          <span className="block text-[11px] font-normal text-white/70">무료 · 스토어 없이 바로 설치</span>
        </p>
        {platform === "android" && deferred ? (
          <button type="button" onClick={install} className="shrink-0 rounded-xl bg-[#ea580c] px-3.5 py-2.5 text-sm font-extrabold">
            바로 설치
          </button>
        ) : (
          <button type="button" onClick={() => setGuideOpen(true)} className="shrink-0 rounded-xl bg-[#ea580c] px-3.5 py-2.5 text-sm font-extrabold">
            설치 방법 보기
          </button>
        )}
        <button type="button" onClick={dismiss} aria-label="설치 안내 닫기" className="-mr-1 shrink-0 rounded-full px-2 py-1 text-xl leading-none text-white/70 hover:text-white">
          ×
        </button>
      </div>

      {guideOpen && (
        <div className="fixed inset-0 z-[70] flex items-end justify-center bg-black/50 sm:items-center" onClick={(e) => e.target === e.currentTarget && setGuideOpen(false)}>
          <div role="dialog" aria-modal="true" aria-labelledby="install-title" className="w-full max-w-md space-y-5 rounded-t-3xl bg-white p-6 pb-8 sm:rounded-3xl">
            <div className="flex items-start justify-between gap-3">
              <h3 id="install-title" className="text-xl font-extrabold text-ink">
                {platform === "ios" ? "아이폰에 집반찬 앱 설치하기" : "안드로이드에 집반찬 앱 설치하기"}
              </h3>
              <button type="button" onClick={() => setGuideOpen(false)} className="rounded-full px-2 text-2xl leading-none text-sub" aria-label="닫기">
                ×
              </button>
            </div>

            {platform === "ios" ? (
              <ol className="space-y-3">
                <Step n={1}>
                  화면 아래(아이패드는 위)의 <b>공유 버튼</b> <ShareIcon /> 을 눌러 주세요.
                </Step>
                <Step n={2}>
                  메뉴를 아래로 내려 <b>&apos;홈 화면에 추가&apos;</b> <span className="rounded border border-line px-1.5 text-xs">⊞</span> 를 눌러 주세요.
                </Step>
                <Step n={3}>
                  오른쪽 위 <b>&apos;추가&apos;</b>를 누르면 홈 화면에 🍱 집반찬 아이콘이 생겨요.
                </Step>
              </ol>
            ) : (
              <ol className="space-y-3">
                <Step n={1}>
                  <b>크롬</b>: 오른쪽 위 <b>⋮ 메뉴</b> → <b>&apos;앱 설치&apos;</b> 또는 <b>&apos;홈 화면에 추가&apos;</b>
                </Step>
                <Step n={2}>
                  <b>삼성 인터넷</b>: 아래 <b>≡ 메뉴</b> → <b>&apos;현재 페이지 추가&apos;</b> → <b>&apos;홈 화면&apos;</b>
                </Step>
                <Step n={3}>홈 화면에 생긴 🍱 집반찬 아이콘으로 앱처럼 열 수 있어요.</Step>
              </ol>
            )}

            {inAppOrOtherBrowser === "1" && (
              <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">
                💡 카카오톡·인스타그램 등 앱 안의 브라우저에서는 설치가 안 될 수 있어요.{" "}
                {platform === "ios" ? "사파리" : "크롬이나 삼성 인터넷"}에서 열어 주세요.
              </p>
            )}

            <div className="grid grid-cols-2 gap-2">
              <button type="button" onClick={dismiss} className="rounded-xl border border-line py-3 font-bold text-sub">
                다음에 할게요
              </button>
              <button type="button" onClick={() => setGuideOpen(false)} className="rounded-xl bg-ink py-3 font-bold text-white">
                알겠어요
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

function Step({ n, children }: { n: number; children: React.ReactNode }) {
  return (
    <li className="flex items-start gap-3 rounded-2xl bg-[#FFF4EC] p-4 text-[15px] leading-relaxed text-ink">
      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#ea580c] text-sm font-extrabold text-white">{n}</span>
      <span>{children}</span>
    </li>
  );
}

/** iOS 공유 아이콘 (□↑) */
function ShareIcon() {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" className="inline-block align-[-4px] text-[#0a84ff]" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-label="공유 버튼">
      <path d="M12 3v12" />
      <path d="M8 7l4-4 4 4" />
      <path d="M6 11v8a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2v-8" />
    </svg>
  );
}
