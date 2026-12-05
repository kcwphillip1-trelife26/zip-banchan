"use client";

import { useEffect, useState } from "react";

type Alert = { type: "cold" | "rain" | "snow"; message: string };
const ICON = { cold: "🥶", rain: "☔", snow: "❄️" };

/** 배송일 새벽 날씨 안내. 실패하거나 특이사항이 없으면 아무것도 표시하지 않음 */
export default function WeatherNotice() {
  const [alerts, setAlerts] = useState<Alert[]>([]);

  useEffect(() => {
    const ctrl = new AbortController();
    fetch("/api/weather", { signal: ctrl.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => Array.isArray(d?.alerts) && setAlerts(d.alerts))
      .catch(() => {}); // 날씨는 부가 정보 — 실패해도 조용히 넘어감
    return () => ctrl.abort();
  }, []);

  if (alerts.length === 0) return null;
  return (
    <div className="space-y-2">
      {alerts.map((a) => (
        <p key={a.type} className="flex items-start gap-2 rounded-xl border border-sky-200 bg-sky-50 px-4 py-3 text-sm font-semibold text-sky-900">
          <span className="text-lg leading-none">{ICON[a.type]}</span>
          {a.message}
        </p>
      ))}
    </div>
  );
}
