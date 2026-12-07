"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { DELIVERY_TYPES } from "@/lib/delivery";

/**
 * 관리자 화면 실시간 새 주문 알림
 * - 7초마다 /api/admin/orders/latest?after=<마지막으로 본 주문 id> 확인
 * - 새 결제 완료 주문이 있으면 오른쪽 위 알림창 + Web Audio "띵동" 소리
 * - [주문 확인하기] → 3. 새벽배송 주문 관리 탭으로 이동
 * 브라우저 정책상 소리는 사장님이 화면을 한 번이라도 누른 뒤부터 납니다.
 */

type Alert = {
  id: number;
  orderNo: string;
  area: string;
  deliveryType: keyof typeof DELIVERY_TYPES;
  deliveryLabel: string;
  amount: number;
  menuSummary: string;
  paymentMethod: string;
  at: string;
};

const POLL_MS = 7000;
const LAST_KEY = "jb_admin_last_order_id";
const MAX_SHOWN = 4;

/** 경쾌한 "띵동" — 높은 음(미) → 낮은 음(도), 종소리처럼 배음을 살짝 섞음 */
function playDingDong(ctx: AudioContext) {
  const t0 = ctx.currentTime + 0.02;
  const master = ctx.createGain();
  master.gain.value = 0.9;
  master.connect(ctx.destination);
  const note = (freq: number, start: number, dur: number) => {
    for (const [mult, vol, type] of [
      [1, 0.5, "sine"],
      [2, 0.12, "sine"],
      [3, 0.05, "triangle"],
    ] as const) {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = type;
      o.frequency.value = freq * mult;
      g.gain.setValueAtTime(0.0001, t0 + start);
      g.gain.exponentialRampToValueAtTime(vol, t0 + start + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + start + dur);
      o.connect(g).connect(master);
      o.start(t0 + start);
      o.stop(t0 + start + dur + 0.05);
    }
  };
  note(1318.5, 0, 0.7); // 띵 (E6)
  note(1046.5, 0.32, 1.1); // 동 (C6)
}

export default function AdminOrderAlerts() {
  const router = useRouter();
  const pathname = usePathname();
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [soundBlocked, setSoundBlocked] = useState(false);
  const lastId = useRef<number | null>(null);
  const audio = useRef<AudioContext | null>(null);
  const pathRef = useRef(pathname);
  useEffect(() => {
    pathRef.current = pathname;
  }, [pathname]);

  // 소리 잠금 해제: 화면을 처음 누르거나 키를 누를 때 오디오 준비 (브라우저 자동재생 정책)
  useEffect(() => {
    const unlock = () => {
      try {
        audio.current ??= new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
        if (audio.current.state === "suspended") void audio.current.resume();
        setSoundBlocked(false);
      } catch {
        /* 오디오를 지원하지 않는 브라우저 */
      }
    };
    window.addEventListener("pointerdown", unlock);
    window.addEventListener("keydown", unlock);
    return () => {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
    };
  }, []);

  // 7초 간격 확인
  useEffect(() => {
    let stop = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const saved = Number(sessionStorage.getItem(LAST_KEY));
      if (saved > 0) lastId.current = saved; // 새로고침 사이에 들어온 주문도 놓치지 않음
    } catch {
      /* 무시 */
    }

    const ring = () => {
      const ctx = audio.current;
      if (ctx && ctx.state === "running") return playDingDong(ctx);
      if (ctx) {
        void ctx.resume().then(() => (ctx.state === "running" ? playDingDong(ctx) : setSoundBlocked(true)));
      } else setSoundBlocked(true);
    };

    const tick = async () => {
      try {
        const q = lastId.current === null ? "" : `?after=${lastId.current}`;
        const res = await fetch(`/api/admin/orders/latest${q}`, { cache: "no-store", signal: AbortSignal.timeout(6000) });
        if (res.status === 401) return; // 로그인 만료 → 더 확인하지 않음
        if (res.ok) {
          const d = (await res.json()) as { latestId: number; orders: Alert[] };
          const first = lastId.current === null;
          lastId.current = d.latestId;
          try {
            sessionStorage.setItem(LAST_KEY, String(d.latestId));
          } catch {
            /* 무시 */
          }
          if (!first && d.orders.length) {
            setAlerts((prev) => [...d.orders.slice().reverse(), ...prev.filter((p) => !d.orders.some((o) => o.id === p.id))].slice(0, MAX_SHOWN));
            ring();
            if (pathRef.current.startsWith("/admin/orders")) router.refresh(); // 주문 관리 화면이면 목록도 바로 갱신
          }
        }
      } catch {
        /* 네트워크 일시 오류 → 다음 차례에 다시 */
      }
      if (!stop) timer = setTimeout(tick, POLL_MS);
    };
    void tick();
    return () => {
      stop = true;
      clearTimeout(timer);
    };
  }, [router]);

  // 읽지 않은 알림이 있으면 브라우저 탭 제목에도 표시
  useEffect(() => {
    if (!alerts.length) return;
    const base = document.title.replace(/^\(\d+\) 🛎️ /, "");
    document.title = `(${alerts.length}) 🛎️ ${base}`;
    return () => {
      document.title = base;
    };
  }, [alerts.length]);

  function openOrders() {
    setAlerts([]);
    router.push("/admin/orders");
    router.refresh();
  }

  if (!alerts.length) return null;

  return (
    <div aria-live="assertive" className="fixed right-3 top-3 z-[80] flex w-[min(380px,calc(100vw-1.5rem))] flex-col gap-3 sm:right-5 sm:top-20">
      {alerts.map((a, i) => (
        <div
          key={a.id}
          role="alert"
          className="jb-pop overflow-hidden rounded-2xl border-2 border-[#ea580c] bg-white shadow-2xl ring-4 ring-orange-200/60"
          style={{ animationDelay: `${i * 60}ms` }}
        >
          <div className="flex items-center justify-between gap-2 bg-[#ea580c] px-4 py-2.5 text-white">
            <p className="flex items-center gap-2 font-extrabold">
              <span className="jb-ring inline-block text-xl">🛎️</span> 새 주문 도착!
            </p>
            <span className="text-xs font-bold text-white/85">{a.at} · {a.paymentMethod}</span>
          </div>
          <div className="space-y-2 px-4 py-3 text-ink">
            <div className="flex flex-wrap items-center gap-2">
              <span className={`rounded-full px-2.5 py-0.5 text-xs font-extrabold ${DELIVERY_TYPES[a.deliveryType]?.badge ?? "bg-gray-100"}`}>
                {DELIVERY_TYPES[a.deliveryType]?.icon} {a.deliveryLabel}
              </span>
              <span className="text-sm font-bold">📍 {a.area}</span>
            </div>
            <p className="text-2xl font-extrabold text-[#ea580c]">{a.amount.toLocaleString()}원</p>
            <p className="text-sm text-sub">🍱 {a.menuSummary}</p>
            <div className="grid grid-cols-[1fr_auto] gap-2 pt-1">
              <button type="button" onClick={openOrders} className="rounded-xl bg-ink py-2.5 text-sm font-extrabold text-white hover:bg-black">
                주문 확인하기 →
              </button>
              <button
                type="button"
                onClick={() => setAlerts((p) => p.filter((x) => x.id !== a.id))}
                className="rounded-xl border border-line px-4 py-2.5 text-sm font-bold text-sub"
              >
                닫기
              </button>
            </div>
          </div>
        </div>
      ))}
      {soundBlocked && (
        <p className="rounded-xl bg-ink/90 px-3 py-2 text-center text-xs font-semibold text-white">🔇 화면을 한 번 누르면 다음 주문부터 알림음이 나와요</p>
      )}
    </div>
  );
}
