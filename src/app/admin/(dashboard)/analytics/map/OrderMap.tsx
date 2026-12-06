"use client";

import Script from "next/script";
import { useCallback, useEffect, useRef, useState } from "react";
import type { MapLocation } from "@/lib/order-map";

/* 네이버 지도 v3 — 필요한 부분만 최소 타입 */
type NLatLng = object;
type NMap = { setCenter(p: NLatLng): void; setZoom(z: number): void; fitBounds(b: object, margin?: object): void; morph(p: NLatLng, z?: number): void };
type NMarker = { setMap(m: NMap | null): void };
type NInfo = { open(m: NMap, anchor: NMarker): void; close(): void };
type Naver = {
  maps: {
    Map: new (el: HTMLElement, o: object) => NMap;
    LatLng: new (lat: number, lng: number) => NLatLng;
    LatLngBounds: new (sw: NLatLng, ne: NLatLng) => object;
    Marker: new (o: object) => NMarker;
    InfoWindow: new (o: object) => NInfo;
    Point: new (x: number, y: number) => object;
    Event: { addListener(t: object, ev: string, fn: () => void): void };
  };
};
declare global {
  interface Window {
    naver?: Naver;
    navermap_authFailure?: () => void;
  }
}

/** 마커·정보창은 HTML 문자열이라, 손님 주소·메뉴 이름은 반드시 이스케이프 */
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const won = (n: number) => `${n.toLocaleString()}원`;
const short = (label: string) => label.replace(/아파트$/, "").replace(/\s+/g, " ").trim();

/** 주문 많을수록 크고 진하게 (브랜드 주황 한 가지 색의 명도 단계) */
function markerStyle(n: number, max: number) {
  const t = max > 1 ? Math.sqrt((n - 1) / (max - 1)) : 1;
  const size = Math.round(30 + 26 * t);
  const light = Math.round(60 - 22 * t); // 60% → 38%
  return { size, color: `hsl(14 100% ${light}%)` };
}

function markerHtml(l: MapLocation, max: number) {
  const { size, color } = markerStyle(l.orders, max);
  const border = l.geocoded ? "3px solid #fff" : "3px dashed #fff";
  return `<div style="position:relative;transform:translate(-50%,-50%);display:flex;flex-direction:column;align-items:center;cursor:pointer">
    <div style="width:${size}px;height:${size}px;border-radius:50%;background:${color};border:${border};box-shadow:0 4px 14px rgba(0,0,0,.28);display:flex;align-items:center;justify-content:center;color:#fff;font:800 ${size > 44 ? 16 : 13}px/1 system-ui,sans-serif">${l.orders}</div>
    <div style="margin-top:4px;white-space:nowrap;background:#fff;color:#1f1f1f;border-radius:999px;padding:3px 9px;font:700 12px/1.2 system-ui,sans-serif;box-shadow:0 2px 8px rgba(0,0,0,.18)">${esc(short(l.label))} · ${l.orders}건${l.geocoded ? "" : " (위치 추정)"}</div>
  </div>`;
}

function infoHtml(l: MapLocation) {
  const row = (k: string, v: string, strong = false) =>
    `<tr><td style="padding:3px 12px 3px 0;color:#6b6b6b">${k}</td><td style="padding:3px 0;text-align:right;${strong ? "font-weight:800;color:#1f1f1f" : "color:#1f1f1f"}">${v}</td></tr>`;
  return `<div style="width:260px;background:#fff;border-radius:16px;box-shadow:0 10px 30px rgba(0,0,0,.22);padding:16px;font:14px/1.4 system-ui,sans-serif;color:#1f1f1f">
    <div style="font-weight:800;font-size:16px">${esc(l.label)}</div>
    <div style="color:#8a8a8a;font-size:12px;margin:2px 0 10px">${esc(l.address)}${l.geocoded ? "" : "<br>⚠️ 좌표를 찾지 못해 방학역 근처에 표시했어요"}</div>
    <table style="width:100%;border-collapse:collapse;font-size:13px">
      ${row("총 주문", `${l.orders}건`, true)}
      ${row("🌙 새벽배송", `${l.dawn}건`)}
      ${row("⏰ 지정시간 · ⚡ 즉시", `${l.scheduled}건 · ${l.express}건`)}
      ${row("누적 매출", won(l.revenue), true)}
      ${row("최근 주문", esc(l.lastOrderAt))}
    </table>
    ${l.recentMenus.length ? `<div style="margin-top:10px;padding-top:8px;border-top:1px solid #eee;font-size:12px;color:#555">🍱 ${l.recentMenus.map(esc).join(", ")}</div>` : ""}
  </div>`;
}

type Status = "loading" | "ready" | "failed" | "nokey";

export default function OrderMap({
  locations,
  center,
  clientId,
}: {
  locations: MapLocation[];
  center: { lat: number; lng: number };
  clientId: string | null;
}) {
  const box = useRef<HTMLDivElement>(null);
  const mapRef = useRef<NMap | null>(null);
  const markers = useRef<Map<string, { marker: NMarker; info: NInfo }>>(new Map());
  const openInfo = useRef<NInfo | null>(null);
  const [status, setStatus] = useState<Status>(clientId ? "loading" : "nokey");
  const [selected, setSelected] = useState<string | null>(null);
  const max = Math.max(1, ...locations.map((l) => l.orders));

  // 인증 실패(Web 서비스 URL 미등록 등) 시 네이버가 호출하는 전역 함수 + 로드 시간 초과
  useEffect(() => {
    if (!clientId) return;
    window.navermap_authFailure = () => setStatus("failed");
    const t = setTimeout(() => setStatus((s) => (s === "loading" && !window.naver?.maps ? "failed" : s)), 10_000);
    return () => clearTimeout(t);
  }, [clientId]);

  const draw = useCallback(() => {
    const naver = window.naver;
    if (!naver?.maps || !box.current) return;
    const { maps } = naver;
    if (!mapRef.current) {
      mapRef.current = new maps.Map(box.current, { center: new maps.LatLng(center.lat, center.lng), zoom: 14, scaleControl: true, zoomControl: true });
    }
    const map = mapRef.current;
    for (const { marker } of markers.current.values()) marker.setMap(null);
    markers.current.clear();
    openInfo.current?.close();

    // 작은 마커가 큰 마커 위에 오도록 주문 적은 순으로 그림
    for (const l of [...locations].sort((a, b) => a.orders - b.orders)) {
      const marker = new maps.Marker({
        position: new maps.LatLng(l.lat, l.lng),
        map,
        title: `${l.label} ${l.orders}건`,
        icon: { content: markerHtml(l, max), anchor: new maps.Point(0, 0) },
        zIndex: l.orders,
      });
      const info = new maps.InfoWindow({ content: infoHtml(l), borderWidth: 0, backgroundColor: "transparent", disableAnchor: true, pixelOffset: new maps.Point(0, -20) });
      maps.Event.addListener(marker, "click", () => {
        openInfo.current?.close();
        info.open(map, marker);
        openInfo.current = info;
        setSelected(l.key);
      });
      markers.current.set(l.key, { marker, info });
    }
    if (locations.length > 1) {
      const lats = locations.map((l) => l.lat);
      const lngs = locations.map((l) => l.lng);
      map.fitBounds(
        new maps.LatLngBounds(new maps.LatLng(Math.min(...lats), Math.min(...lngs)), new maps.LatLng(Math.max(...lats), Math.max(...lngs))),
        { top: 60, right: 60, bottom: 60, left: 60 },
      );
    } else {
      map.setCenter(new maps.LatLng(locations[0]?.lat ?? center.lat, locations[0]?.lng ?? center.lng));
      map.setZoom(15);
    }
    setStatus("ready");
  }, [locations, center, max]);

  // 기간·필터가 바뀌면 다시 그림 (스크립트가 이미 로드된 경우)
  useEffect(() => {
    if (window.naver?.maps) draw();
  }, [draw]);

  function focus(l: MapLocation) {
    setSelected(l.key);
    const m = markers.current.get(l.key);
    const naver = window.naver;
    if (!m || !mapRef.current || !naver) return;
    mapRef.current.morph(new naver.maps.LatLng(l.lat, l.lng), 16);
    openInfo.current?.close();
    m.info.open(mapRef.current, m.marker);
    openInfo.current = m.info;
  }

  const dawnRows = locations.filter((l) => l.dawn > 0).sort((a, b) => b.dawn - a.dawn);

  return (
    <div className="grid gap-6 xl:grid-cols-[1fr_400px]">
      {clientId && (
        <Script
          src={`https://oapi.map.naver.com/openapi/v3/maps.js?ncpKeyId=${encodeURIComponent(clientId)}`}
          strategy="afterInteractive"
          onReady={draw}
          onError={() => setStatus("failed")}
        />
      )}

      {/* 지도 */}
      <div className="relative h-[480px] overflow-hidden rounded-2xl bg-[#eef1ee] shadow-card xl:h-[640px]">
        <div ref={box} className="h-full w-full" aria-label="아파트·상권별 주문 지도" />
        {status !== "ready" && (
          <div className="absolute inset-0 flex items-center justify-center p-8 text-center">
            {status === "loading" ? (
              <p className="text-sm font-bold text-sub">🗺️ 네이버 지도를 불러오는 중...</p>
            ) : (
              <div className="max-w-md space-y-2 rounded-2xl bg-white/95 p-6 shadow-card">
                <p className="text-lg font-extrabold text-ink">🗺️ 지도를 불러오지 못했어요</p>
                <p className="text-sm leading-relaxed text-sub">
                  {status === "nokey" ? (
                    <>환경변수 <code>NAVER_MAPS_CLIENT_ID</code>(또는 <code>NEXT_PUBLIC_NAVER_MAPS_CLIENT_ID</code>)를 설정해 주세요.</>
                  ) : (
                    <>
                      네이버 클라우드 콘솔 → Maps → Application 의 <b>Web 서비스 URL</b>에 지금 주소(
                      <code>{typeof window !== "undefined" ? window.location.origin : ""}</code>)가 등록돼 있는지 확인해 주세요.
                    </>
                  )}
                </p>
                <p className="text-sm font-bold text-brand">👉 오른쪽 순위표와 새벽배송 집계표는 그대로 볼 수 있어요.</p>
              </div>
            )}
          </div>
        )}
        {status === "ready" && locations.length === 0 && (
          <div className="pointer-events-none absolute inset-x-0 top-4 mx-auto w-fit rounded-full bg-white/95 px-4 py-2 text-sm font-bold text-sub shadow-card">
            이 기간에는 주문이 없어요
          </div>
        )}
        {status === "ready" && locations.length > 0 && (
          <div className="pointer-events-none absolute bottom-3 left-3 flex items-center gap-2 rounded-xl bg-white/95 px-3 py-2 text-[11px] text-sub shadow-card">
            주문 적음
            {[1, 0.66, 0.33, 0].map((t) => (
              <span key={t} className="inline-block rounded-full" style={{ width: 10 + 8 * (1 - t), height: 10 + 8 * (1 - t), background: `hsl(14 100% ${Math.round(38 + 22 * t)}%)` }} />
            ))}
            많음 · 점선 = 위치 추정
          </div>
        )}
      </div>

      {/* 순위 리스트 + 새벽배송 집계표 (지도가 안 떠도 항상 보임) */}
      <aside className="space-y-6">
        <section className="rounded-2xl bg-white p-5 shadow-card">
          <h2 className="font-extrabold text-ink">🏢 아파트 단지별 주문 순위</h2>
          <p className="mb-3 text-xs text-sub">누르면 지도에서 위치를 보여줘요</p>
          {locations.length === 0 ? (
            <p className="rounded-xl bg-gray-bg py-8 text-center text-sm text-sub">이 기간에는 주문이 없어요</p>
          ) : (
            <ol className="max-h-[340px] space-y-1 overflow-y-auto pr-1">
              {locations.map((l, i) => (
                <li key={l.key}>
                  <button
                    type="button"
                    onClick={() => focus(l)}
                    className={`flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left transition hover:bg-[#FFF4EC] ${selected === l.key ? "bg-[#FFF4EC] ring-1 ring-brand/40" : ""}`}
                  >
                    <b className={`w-6 text-center ${i < 3 ? "text-brand" : "text-sub"}`}>{i + 1}</b>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-bold text-ink">
                        {l.label}
                        {!l.geocoded && <span className="ml-1 text-[11px] font-normal text-amber-600">위치 추정</span>}
                      </span>
                      <span className="block truncate text-xs text-sub">
                        새벽 {l.dawn} · 지정 {l.scheduled} · 즉시 {l.express} · {won(l.revenue)}
                      </span>
                    </span>
                    <b className="shrink-0 text-ink">{l.orders}건</b>
                  </button>
                </li>
              ))}
            </ol>
          )}
        </section>

        <section className="rounded-2xl bg-white p-5 shadow-card">
          <h2 className="mb-3 font-extrabold text-ink">🌙 새벽배송 집계표</h2>
          {dawnRows.length === 0 ? (
            <p className="rounded-xl bg-gray-bg py-6 text-center text-sm text-sub">이 기간 새벽배송 주문이 없어요</p>
          ) : (
            <table className="w-full text-sm">
              <thead className="text-left text-xs text-sub">
                <tr className="border-b border-line">
                  <th className="py-2">단지 / 배송지</th>
                  <th className="text-right">새벽</th>
                  <th className="text-right">전체 대비</th>
                </tr>
              </thead>
              <tbody>
                {dawnRows.map((l) => (
                  <tr key={l.key} className="border-b border-line last:border-0">
                    <td className="max-w-[200px] truncate py-2 pr-2 font-semibold text-ink">{l.label}</td>
                    <td className="text-right font-bold">{l.dawn}건</td>
                    <td className="text-right text-sub">{Math.round((l.dawn / l.orders) * 100)}%</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-line font-extrabold">
                  <td className="py-2">합계</td>
                  <td className="text-right">{dawnRows.reduce((s, l) => s + l.dawn, 0)}건</td>
                  <td />
                </tr>
              </tfoot>
            </table>
          )}
        </section>
      </aside>
    </div>
  );
}
