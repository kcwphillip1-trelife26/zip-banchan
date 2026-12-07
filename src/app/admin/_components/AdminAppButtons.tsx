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
 * 관리자 헤더 (휴대폰·PC 모두):
 *  [📲 관리자 전용 앱 다운로드(홈 화면 설치)] — 관리자 매니페스트(id zip-banchan-admin-v1)로 받은 설치 신호만 사용
 *                               (app/admin/layout.tsx 의 EARLY 스크립트가 페이지 시작 때 잡아 둠)
 *  [🔔 휴대폰 주문 알림 권한 켜기] — 알림 권한 → 기존 구독 해제 → 새 VAPID 키로 구독 → DB 저장 → 테스트 푸시 즉시 발송
 *  [🧪 테스트 알림 보내기]       — 이 기기로 테스트 푸시 1건 (잠금화면 도착 확인용)
 */

type PushState = "checking" | "off" | "on" | "busy" | "denied" | "unsupported" | "needs-install";
type AppMode = "browser" | "admin-app" | "customer-app";
type AdminWindow = Window & { __jbAdminInstall?: InstallPromptEvent | null; __jbAdminInstalled?: boolean };

const noop = () => () => {};
const readEnv = () => {
  let launch = "";
  try {
    launch = sessionStorage.getItem("jb_launch") ?? "";
  } catch {
    /* 무시 */
  }
  // 홈 화면 앱으로 실행 중이면, 관리자 앱인지(첫 화면이 /admin) 손님용 앱 안에서 들어왔는지 구분
  const mode: AppMode = !isStandalone() ? "browser" : launch === "customer" ? "customer-app" : "admin-app";
  return `${detectPlatform()}|${mode}|${isInAppBrowser() ? 1 : 0}`;
};

/** 설치 신호 · 설치 완료 상태 (EARLY 스크립트가 window 에 보관) */
function subscribeInstall(cb: () => void) {
  window.addEventListener("jb-admin-installable", cb);
  window.addEventListener("jb-admin-installed", cb);
  return () => {
    window.removeEventListener("jb-admin-installable", cb);
    window.removeEventListener("jb-admin-installed", cb);
  };
}
const readInstall = () => {
  const w = window as AdminWindow;
  return w.__jbAdminInstalled ? "installed" : w.__jbAdminInstall ? "ready" : "none";
};

/** 서버 공개키 (런타임 값 우선, 없으면 빌드 때 넣은 NEXT_PUBLIC_VAPID_PUBLIC_KEY) */
async function getPublicKey(): Promise<string | null> {
  const cfg = await fetch("/api/admin/push-subscribe", { cache: "no-store" })
    .then((r) => r.json())
    .catch(() => null);
  if (cfg && !cfg.configured) return null;
  return cfg?.publicKey || process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || null;
}

/** 이 구독이 지금 서버 키로 만들어진 것인지 */
function sameKey(sub: PushSubscription, publicKey: string) {
  const k = sub.options?.applicationServerKey;
  if (!k) return true; // 확인할 수 없는 브라우저는 그대로 둠
  const a = new Uint8Array(k);
  const b = urlBase64ToUint8Array(publicKey);
  return a.length === b.length && a.every((v, i) => v === b[i]);
}

async function postJson(method: string, body: unknown) {
  const res = await fetch("/api/admin/push-subscribe", { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
  const data = await res?.json().catch(() => null);
  return { ok: !!res?.ok, data: (data ?? {}) as { message?: string; subscribed?: boolean; expired?: boolean } };
}

export default function AdminAppButtons() {
  // 서버 렌더 때는 "PC" 로 보고 아무것도 안 그림 → 화면 불일치 없음
  const env = useSyncExternalStore(noop, readEnv, () => "other|browser|0");
  const [platform, mode, inAppFlag] = env.split("|") as [Platform, AppMode, string];
  const install = useSyncExternalStore(subscribeInstall, readInstall, () => "none");

  const [guide, setGuide] = useState<null | "install" | "push-ios" | "customer-app">(null);
  const [push, setPush] = useState<PushState>("checking");
  const [testing, setTesting] = useState(false);
  const [msg, setMsg] = useState<{ text: string; tone: "ok" | "warn" } | null>(null);

  // 서비스 워커(범위 "/") 등록 + 이미 알림을 켠 기기인지 확인. 서버 키가 바뀌었으면 조용히 새로 구독
  useEffect(() => {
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
      const key = await getPublicKey();
      if (key && Notification.permission === "granted" && !sameKey(sub, key)) {
        // 예전 키로 만든 구독 → 푸시가 거절되므로 새 키로 다시 발급
        const fresh = await resubscribe(reg, key).catch(() => null);
        const saved = fresh ? (await postJson("POST", { ...fresh.toJSON(), silent: true })).ok : false;
        if (alive) setPush(saved ? "on" : "off");
        return;
      }
      const r = await postJson("PUT", { endpoint: sub.endpoint });
      if (!alive) return;
      if (r.data.subscribed) return setPush("on");
      // 브라우저에는 구독이 있는데 서버에 없으면(예: 만료로 삭제) 조용히 다시 등록
      const again = await postJson("POST", { ...sub.toJSON(), silent: true });
      if (alive) setPush(again.ok ? "on" : "off");
    })();
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (!msg) return;
    const t = setTimeout(() => setMsg(null), 8000);
    return () => clearTimeout(t);
  }, [msg]);

  async function resubscribe(reg: ServiceWorkerRegistration, key: string) {
    const old = await reg.pushManager.getSubscription();
    if (old) {
      // 서버에서도 예전 기기 정보를 지움 (실패해도 계속)
      await postJson("DELETE", { endpoint: old.endpoint });
      await old.unsubscribe().catch(() => {});
    }
    return reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(key) });
  }

  async function onInstall() {
    if (mode === "customer-app") return setGuide("customer-app");
    const e = (window as AdminWindow).__jbAdminInstall;
    if (!e) return setGuide("install");
    await e.prompt();
    const { outcome } = await e.userChoice;
    (window as AdminWindow).__jbAdminInstall = null; // 한 번 쓴 신호는 다시 못 씀
    if (outcome === "accepted") (window as AdminWindow).__jbAdminInstalled = true;
    window.dispatchEvent(new Event(outcome === "accepted" ? "jb-admin-installed" : "jb-admin-installable"));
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
      const key = await getPublicKey();
      if (!key) {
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
      // 예전(만료됐을 수 있는) 구독은 해제하고 지금 키로 새로 발급
      const sub = await resubscribe(reg, key);
      const r = await postJson("POST", sub.toJSON());
      setPush(r.ok ? "on" : "off");
      setMsg({ text: r.data.message ?? (r.ok ? "휴대폰 주문 알림을 켰어요!" : "알림 기기를 저장하지 못했어요."), tone: r.ok ? "ok" : "warn" });
    } catch {
      setPush("off");
      setMsg({ text: "알림을 켜지 못했어요. 잠시 후 다시 시도해 주세요.", tone: "warn" });
    }
  }

  async function sendTest() {
    setTesting(true);
    try {
      const reg = await registerServiceWorker();
      const sub = await reg?.pushManager.getSubscription().catch(() => null);
      if (!sub) {
        setPush("off");
        return setMsg({ text: "이 휴대폰은 알림 등록이 없어요. [🔔 휴대폰 주문 알림 켜기]를 눌러 주세요.", tone: "warn" });
      }
      const r = await postJson("PATCH", { endpoint: sub.endpoint });
      if (r.data.expired) setPush("off");
      setMsg({ text: r.data.message ?? (r.ok ? "테스트 알림을 보냈어요." : "테스트 알림을 보내지 못했어요."), tone: r.ok ? "ok" : "warn" });
    } finally {
      setTesting(false);
    }
  }

  async function turnOff() {
    if (!confirm("이 휴대폰의 새 주문 알림을 끌까요?")) return;
    setPush("busy");
    const reg = await registerServiceWorker();
    const sub = await reg?.pushManager.getSubscription().catch(() => null);
    if (sub) {
      await postJson("DELETE", { endpoint: sub.endpoint });
      await sub.unsubscribe().catch(() => {});
    }
    setPush("off");
    setMsg({ text: "이 휴대폰의 주문 알림을 껐어요.", tone: "ok" });
  }

  return (
    <>
      <div className="flex w-full flex-wrap gap-2 sm:w-auto">
        {mode === "admin-app" ? (
          <span className="flex-1 rounded-lg border border-white/20 px-3 py-2 text-center text-sm font-bold text-white/80 sm:flex-none">✅ 관리자 앱으로 실행 중</span>
        ) : install === "installed" ? (
          <span className="flex-1 rounded-lg border border-white/20 px-3 py-2 text-center text-sm font-bold text-white/80 sm:flex-none">✅ 관리자 앱 설치됨</span>
        ) : (
          <button type="button" onClick={onInstall} className="flex-1 rounded-lg bg-white px-3 py-2 text-sm font-extrabold text-ink sm:flex-none">
            📲 관리자 전용 앱 다운로드(홈 화면 설치)
          </button>
        )}
        {push === "on" ? (
          <>
            <button type="button" onClick={turnOff} className="flex-1 rounded-lg border border-green-400/60 bg-green-500/15 px-3 py-2 text-sm font-extrabold text-green-300 sm:flex-none">
              🔔 주문 알림 켜짐
            </button>
            <button
              type="button"
              onClick={sendTest}
              disabled={testing}
              className="flex-1 rounded-lg bg-[#ea580c] px-3 py-2 text-sm font-extrabold text-white disabled:opacity-60 sm:flex-none"
            >
              {testing ? "보내는 중..." : "🧪 테스트 알림 보내기"}
            </button>
          </>
        ) : (
          <button
            type="button"
            onClick={turnOn}
            disabled={push === "busy" || push === "checking"}
            className="flex-1 rounded-lg bg-[#ea580c] px-3 py-2 text-sm font-extrabold text-white disabled:opacity-60 sm:flex-none"
          >
            {push === "busy" ? "알림 켜는 중..." : "🔔 휴대폰 주문 알림 권한 켜기"}
          </button>
        )}
      </div>

      {install === "installed" && mode === "browser" && (
        <p className="w-full rounded-lg bg-green-500/15 px-3 py-2 text-sm font-semibold text-green-200">
          관리자 앱을 설치했어요. 홈 화면의 <b>남색 &apos;집반찬 관리자&apos;</b> 아이콘으로 열고, 그 앱에서 알림을 켜 주세요.
        </p>
      )}

      {mode === "customer-app" && (
        <p className="w-full rounded-lg bg-amber-400/15 px-3 py-2 text-sm font-semibold text-amber-200">
          지금은 <b>손님용 집반찬 앱</b> 안에서 관리자 화면을 보고 있어요. 관리자 앱을 따로 설치하려면 {platform === "ios" ? "사파리" : "크롬"}에서 관리자 주소를 열어 주세요.
        </p>
      )}

      {msg && (
        <p role="status" className={`w-full rounded-lg px-3 py-2 text-sm font-semibold ${msg.tone === "ok" ? "bg-green-500/15 text-green-200" : "bg-amber-400/15 text-amber-200"}`}>
          {msg.text}
        </p>
      )}

      {guide && (
        <div className="fixed inset-0 z-[90] flex items-end justify-center bg-black/60 text-ink sm:items-center" onClick={(e) => e.target === e.currentTarget && setGuide(null)}>
          <div role="dialog" aria-modal="true" aria-labelledby="admin-guide-title" className="w-full max-w-md space-y-4 rounded-t-3xl bg-white p-6 pb-8 sm:rounded-3xl">
            <h3 id="admin-guide-title" className="text-xl font-extrabold">
              {guide === "push-ios"
                ? "아이폰에서 주문 알림 받기"
                : guide === "customer-app"
                  ? "손님용 앱과 따로 설치해 주세요"
                  : platform === "ios"
                    ? "아이폰에 관리자 앱 설치하기"
                    : platform === "android"
                      ? "안드로이드에 관리자 앱 설치하기"
                      : "PC에 관리자 앱 설치하기"}
            </h3>
            {guide === "push-ios" && (
              <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">
                아이폰은 <b>홈 화면에 설치한 관리자 앱</b>에서만 알림을 받을 수 있어요. 아래 순서로 설치한 뒤, 설치된 앱에서 다시 <b>[🔔 휴대폰 주문 알림 켜기]</b>를 눌러 주세요.
              </p>
            )}
            {guide === "customer-app" && (
              <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">
                지금 화면은 <b>손님용 집반찬 앱</b> 안이라 여기서는 관리자 앱을 설치할 수 없어요. 이 앱을 닫고 <b>{platform === "ios" ? "사파리" : "크롬"}</b>에서 관리자 주소(<b>/admin</b>)를 연 뒤 아래 순서대로 설치해 주세요.
              </p>
            )}
            {guide === "install" && platform !== "ios" && (
              <p className="rounded-xl bg-slate-100 px-4 py-3 text-sm text-slate-700">
                💡 설치 팝업이 바로 안 뜨면 이미 설치돼 있을 수 있어요. 홈 화면에 <b>남색 &apos;집반찬 관리자&apos;</b> 아이콘이 있는지 먼저 확인해 주세요. (주황색은 손님용 앱이에요)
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
              ) : platform === "other" ? (
                <>
                  <GuideStep n={1}>
                    <b>크롬·엣지</b>: 주소창 오른쪽 끝의 <b>설치 아이콘(⊕ / 🖥️↓)</b>을 누르거나, <b>⋮ 메뉴 → &apos;집반찬 관리자 설치&apos;</b>
                  </GuideStep>
                  <GuideStep n={2}>
                    <b>맥 사파리</b>: 메뉴 막대의 <b>파일 → &apos;Dock에 추가&apos;</b>
                  </GuideStep>
                  <GuideStep n={3}>설치되면 바탕화면·Dock 의 <b>남색 집반찬 관리자 아이콘</b>으로 따로 열려요. (파이어폭스는 앱 설치를 지원하지 않아요)</GuideStep>
                </>
              ) : (
                <>
                  <GuideStep n={1}>
                    <b>크롬</b>에서 관리자 화면을 연 상태로 오른쪽 위 <b>⋮ 메뉴</b>를 눌러 주세요.
                  </GuideStep>
                  <GuideStep n={2}>
                    <b>&apos;앱 설치&apos;</b> 또는 <b>&apos;홈 화면에 추가&apos;</b> → 이름이 <b>&apos;집반찬 관리자&apos;</b>인지 확인 → <b>&apos;설치&apos;</b>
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
