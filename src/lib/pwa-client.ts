"use client";

/** 브라우저 전용 PWA 도우미 (앱 설치 · 서비스 워커 · 웹 푸시) — 비밀 값 없음 */

export type Platform = "ios" | "android" | "other";
export type InstallPromptEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };

export function detectPlatform(): Platform {
  const ua = navigator.userAgent;
  // iPadOS 는 데스크톱 사파리처럼 보이므로 터치 지원으로 구분
  if (/iPhone|iPad|iPod/i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return "ios";
  return /Android/i.test(ua) ? "android" : "other";
}

/** 홈 화면에 설치된 앱으로 실행 중인가 */
export function isStandalone() {
  return window.matchMedia?.("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

/** 카카오톡·인스타그램 등 앱 안의 브라우저 (설치·알림이 막혀 있는 경우가 많음) */
export const isInAppBrowser = () => /KAKAOTALK|NAVER|Instagram|FBAN|FBAV|Line\//i.test(navigator.userAgent);

/**
 * 서비스 워커 등록 (손님·관리자 공용 /sw.js, 범위 "/")
 * 범위가 "/" 라서 손님 화면(/)과 관리자 화면(/admin) 모두를 맡고, 화면이 꺼져 있어도 푸시를 받아 알림을 띄움
 */
export async function registerServiceWorker() {
  if (!("serviceWorker" in navigator)) return null;
  try {
    await navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" });
    return await navigator.serviceWorker.ready;
  } catch {
    return null;
  }
}

/** 이 브라우저가 웹 푸시를 지원하는가 (아이폰은 홈 화면 앱으로 실행했을 때만 지원) */
export const pushSupported = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

/** VAPID 공개키(base64url) → applicationServerKey */
export function urlBase64ToUint8Array(base64: string) {
  const padded = (base64 + "=".repeat((4 - (base64.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(padded);
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}
