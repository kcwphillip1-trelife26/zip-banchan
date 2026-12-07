"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import {
  detectPlatform,
  isInAppBrowser,
  isStandalone,
  pushSupported,
  registerServiceWorker,
  urlBase64ToUint8Array,
  type InstallPromptEvent,
  type Platform,
} from "@/lib/pwa-client";

/**
 * 관리자 헤더 (모바일에서만):
 *  [📲 관리자 전용 앱 설치하기]  — 손님용 앱과 별도로 "집반찬 관리자" 앱 설치 (안드로이드: 바로 설치 팝업, 아이폰: 안내)
 *  [🔔 휴대폰 주문 알림 켜기]    — 알림 권한 요청 → 푸시 구독 → /api/admin/push-subscribe 에 저장
 */

type PushState = "checking" | "off" | "on" | "busy" | "denied" | "unsupported" | "needs-install";

const noop = () => () => {};
const readEnv = () => `${detectPlatform()}|${isStandalone() ? 1 : 0}|${isInAppBrowser() ? 1 : 0}`;

export default function AdminAppButtons() {
  // 서버 렌더 때는 "PC" 로 보고 아무것도 안 그림 → 화면 불일치 없음
  const env = useSyncExternalStore(noop, readEnv, () => "other|0|0");
  const [platform, standaloneFlag, inAppFlag] = env.split("|") as [Platform, string, string];
  const standalone = standaloneFlag === "1";
  const mobile = platform !== "other";

  const [deferred, setDeferred] = useState<InstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(false);
  const [guide, setGuide] = useState<null | "install" | "push-ios">(null);
  const [push, setPush] = useState<PushState>("checking");
  const [msg, setMsg] = useState<{ text: string; tone: "ok" | "warn" } | null>(null);

  // 설치 이벤트 받기 + 서비스 워커 등록 + 이미 알림을 켠 기기인지 확인
  useEffect(() => {
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setDeferred(e as InstallPromptEvent);
    };
    const onInstalled = () => setInstalled(true);
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);

    let alive = true;
    (async () => {
      const reg = await registerServiceWorker();
      if (!alive) return;
      if (!pushSupported() || !reg) {
        // 아이폰 사파리는 홈 화면 앱으로 실행했을 때만 알림을 받을 수 있음
        setPush(detectPlatform() === "ios" && !isStandalone() ? "needs-install" : "unsupported");
        return;
      }
      if (Notification.permission === "denied") return setPush("denied");
      const sub = await reg.pushManager.getSubscription().catch(() => null);
      if (!sub) return setPush("off");
      // 브라우저에는 구독이 있는데 서버에 없으면(예: DB 초기화) 조용히 다시 등록
      const r = await fetch("/api/admin/push-subscribe", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ endpoint: sub.endpoint }) })
        .then((x) => x.json())
        .catch(() => null);
      if (!alive) return;
      if (r?.subscribed) return setPush("on");
      const again = await save(sub, true);
      if (alive) setPush(again ? "on" : "off");
    })();
    return () => {
      alive = false;
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  useEffect(() => {
    if (!msg) return;
    const t = setTimeout(() => setMsg(null), 6000);
    return () => clearTimeout(t);
  }, [msg]);

  async function install() {
    if (!deferred) return setGuide("install");
    await deferred.prompt();
    const { outcome } = await deferred.userChoice;
    setDeferred(null);
    if (outcome === "accepted") {
      setInstalled(true);
      setMsg({ text: "관리자 앱을 설치했어요. 홈 화면의 '집반찬 관리자' 아이콘으로 열어 주세요.", tone: "ok" });
    }
  }

  async function save(sub: PushSubscription, silent = false) {
    const res = await fetch("/api/admin/push-subscribe", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...sub.toJSON(), silent }),
    }).catch(() => null);
    const d = await res?.json().catch(() => null);
    if (!res?.ok) {
      if (!silent) setMsg({ text: d?.message ?? "알림 기기를 저장하지 못했어요.", tone: "warn" });
      return false;
    }
    return true;
  }

  async function turnOn() {
    if (push === "needs-install") return setGuide("push-ios");
    if (push === "unsupported") {
      return setMsg({
        text: inAppFlag === "1" ? "카카오톡 등 앱 안의 브라우저에서는 알림을 켤 수 없어요. 크롬·사파리로 열어 주세요." : "이 브라우저는 휴대폰 알림을 지원하지 않아요. 크롬(안드로이드)이나 설치한 관리자 앱(아이폰)에서 켜 주세요.",
        tone: "warn",
      });
    }
    if (push === "denied") {
      return setMsg({ text: "알림이 차단돼 있어요. 휴대폰 설정 → 알림에서 이 앱(사이트)의 알림을 허용한 뒤 다시 눌러 주세요.", tone: "warn" });
    }
    setPush("busy");
    try {
      const cfg = await fetch("/api/admin/push-subscribe", { cache: "no-store" }).then((r) => r.json());
      if (!cfg?.configured || !cfg.publicKey) {
        setPush("off");
        return setMsg({ text: "서버에 알림 키(VAPID)가 아직 설정되지 않았어요. Vercel 환경변수를 확인해 주세요.", tone: "warn" });
      }
      const perm = await Notification.requestPermission();
      if (perm !== "granted") {
        setPush(perm === "denied" ? "denied" : "off");
        return setMsg({ text: "알림을 허용해야 새 주문을 휴대폰으로 받을 수 있어요.", tone: "warn" });
      }
      const reg = await registerServiceWorker();
      if (!reg) throw new Error("sw");
      let sub = await reg.pushManager.getSubscription();
      // 서버 키가 바뀌었으면 예전 구독을 지우고 새로 만듦
      if (sub) await sub.unsubscribe().catch(() => {});
      sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(cfg.publicKey) });
      if (await save(sub)) {
        setPush("on");
        setMsg({ text: "휴대폰 주문 알림을 켰어요! 확인 알림이 곧 도착해요.", tone: "ok" });
      } else setPush("off");
    } catch {
      setPush("off");
      setMsg({ text: "알림을 켜지 못했어요. 잠시 후 다시 시도해 주세요.", tone: "warn" });
    }
  }

  async function turnOff() {
    if (!confirm("이 휴대폰의 새 주문 알림을 끌까요?")) return;
    setPush("busy");
    const reg = await registerServiceWorker();
    const sub = await reg?.pushManager.getSubscription().catch(() => null);
    if (sub) {
      await fetch("/api/admin/push-subscribe", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ endpoint: sub.endpoint }) }).catch(() => {});
      await sub.unsubscribe().catch(() => {});
    }
    setPush("off");
    setMsg({ text: "이 휴대폰의 주문 알림을 껐어요.", tone: "ok" });
  }

  if (!mobile) return null;
  const showInstall = !standalone && !installed;

  return (
    <>
      <div className="flex w-full flex-wrap gap-2 sm:w-auto">
        {showInstall && (
          <button type="button" onClick={install} className="flex-1 rounded-lg bg-white px-3 py-2 text-sm font-extrabold text-ink sm:flex-none">
            📲 관리자 전용 앱 설치하기
          </button>
        )}
        {push === "on" ? (
          <button type="button" onClick={turnOff} className="flex-1 rounded-lg border border-green-400/60 bg-green-500/15 px-3 py-2 text-sm font-extrabold text-green-300 sm:flex-none">
            🔔 주문 알림 켜짐
          </button>
        ) : (
          <button
            type="button"
            onClick={turnOn}
            disabled={push === "busy" || push === "checking"}
            className="flex-1 rounded-lg bg-[#ea580c] px-3 py-2 text-sm font-extrabold text-white disabled:opacity-60 sm:flex-none"
          >
            {push === "busy" ? "알림 켜는 중..." : "🔔 휴대폰 주문 알림 켜기"}
          </button>
        )}
      </div>

      {msg && (
        <p role="status" className={`w-full rounded-lg px-3 py-2 text-sm font-semibold ${msg.tone === "ok" ? "bg-green-500/15 text-green-200" : "bg-amber-400/15 text-amber-200"}`}>
          {msg.text}
        </p>
      )}

      {guide && (
        <div className="fixed inset-0 z-[90] flex items-end justify-center bg-black/60 text-ink sm:items-center" onClick={(e) => e.target === e.currentTarget && setGuide(null)}>
          <div role="dialog" aria-modal="true" aria-labelledby="admin-guide-title" className="w-full max-w-md space-y-4 rounded-t-3xl bg-white p-6 pb-8 sm:rounded-3xl">
            <h3 id="admin-guide-title" className="text-xl font-extrabold">
              {guide === "push-ios" ? "아이폰에서 주문 알림 받기" : platform === "ios" ? "아이폰에 관리자 앱 설치하기" : "안드로이드에 관리자 앱 설치하기"}
            </h3>
            {guide === "push-ios" && (
              <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">
                아이폰은 <b>홈 화면에 설치한 관리자 앱</b>에서만 알림을 받을 수 있어요. 아래 순서로 설치한 뒤, 설치된 앱에서 다시 <b>[🔔 휴대폰 주문 알림 켜기]</b>를 눌러 주세요.
              </p>
            )}
            <ol className="space-y-3 text-[15px] leading-relaxed">
              {platform === "ios" ? (
                <>
                  <GuideStep n={1}>
                    <b>사파리</b>에서 관리자 화면을 연 상태로 아래쪽 <b>공유 버튼(□↑)</b>을 눌러 주세요.
                  </GuideStep>
                  <GuideStep n={2}>
                    <b>&apos;홈 화면에 추가&apos;</b>를 누르고 이름이 <b>&apos;집반찬 관리자&apos;</b>인지 확인 후 <b>&apos;추가&apos;</b>.
                  </GuideStep>
                  <GuideStep n={3}>홈 화면의 <b>남색 집반찬 관리자 아이콘</b>으로 열고, 로그인하면 끝!</GuideStep>
                </>
              ) : (
                <>
                  <GuideStep n={1}>
                    <b>크롬</b>에서 관리자 화면을 연 상태로 오른쪽 위 <b>⋮ 메뉴</b>를 눌러 주세요.
                  </GuideStep>
                  <GuideStep n={2}>
                    <b>&apos;앱 설치&apos;</b> 또는 <b>&apos;홈 화면에 추가&apos;</b> → <b>&apos;설치&apos;</b>
                  </GuideStep>
                  <GuideStep n={3}>홈 화면의 <b>남색 집반찬 관리자 아이콘</b>으로 열면 손님용 앱과 따로 실행돼요.</GuideStep>
                </>
              )}
            </ol>
            {inAppFlag === "1" && (
              <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">💡 카카오톡 등 앱 안의 브라우저에서는 설치가 안 돼요. {platform === "ios" ? "사파리" : "크롬"}로 열어 주세요.</p>
            )}
            <button type="button" onClick={() => setGuide(null)} className="w-full rounded-xl bg-ink py-3 font-bold text-white">
              알겠어요
            </button>
          </div>
        </div>
      )}
    </>
  );
}

function GuideStep({ n, children }: { n: number; children: React.ReactNode }) {
  return (
    <li className="flex items-start gap-3 rounded-2xl bg-slate-100 p-4">
      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#111827] text-sm font-extrabold text-orange-400">{n}</span>
      <span>{children}</span>
    </li>
  );
}
