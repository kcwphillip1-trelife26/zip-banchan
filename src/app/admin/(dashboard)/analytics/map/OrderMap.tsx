"use client";

import Link from "next/link";
import Script from "next/script";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { MapDeliveryFilter, MapLocation, MapPeriod, OrderMapData } from "@/lib/order-map";
import { buildClusters, isDawnHeavy, type Cluster } from "./cluster";

/* 네이버 지도 v3 — 필요한 부분만 최소 타입 */
type NLatLng = object;
type NMap = {
  setCenter(p: NLatLng): void;
  setZoom(z: number): void;
  getZoom(): number;
  fitBounds(b: object, margin?: object): void;
  morph(p: NLatLng, z?: number): void;
};
type NMarker = { setMap(m: NMap | null): void };
type Naver = {
  maps: {
    Map: new (el: HTMLElement, o: object) => NMap;
    LatLng: new (lat: number, lng: number) => NLatLng;
    LatLngBounds: new (sw: NLatLng, ne: NLatLng) => object;
    Marker: new (o: object) => NMarker;
    Point: new (x: number, y: number) => object;
    Position: { TOP_RIGHT: number; RIGHT_CENTER: number };
    Event: { addListener(t: object, ev: string, fn: (...a: unknown[]) => void): void };
  };
};
declare global {
  interface Window {
    naver?: Naver;
    navermap_authFailure?: () => void;
  }
}

const CLUSTER_MAX_ZOOM = 13; // 이 줌 이하면 구·동 단위로 합쳐 보여줌
const won = (n: number) => `${n.toLocaleString()}원`;
/** 마커는 HTML 문자열이라 손님 주소·단지명은 반드시 이스케이프 */
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** 새벽배송이 절반 이상이면 그린, 아니면(지정·즉시 위주) 오렌지 — 반투명 */
const GREEN = "rgba(3, 155, 90, 0.82)";
const ORANGE = "rgba(255, 106, 0, 0.85)";
const CLUSTER = "rgba(22, 96, 70, 0.9)";

function sizeFor(n: number, max: number, min = 34, span = 26) {
  return Math.round(min + span * Math.sqrt(Math.max(0, n - 1) / Math.max(1, max - 1)));
}

/** 단지 마커: 반투명 원 안에 숫자만, 호버하면 단지명 툴팁 */
function complexHtml(l: MapLocation, max: number) {
  const size = sizeFor(l.orders, max);
  const bg = isDawnHeavy(l) ? GREEN : ORANGE;
  return `<div class="jb-mk" style="transform:translate(-50%,-50%);cursor:pointer;position:relative">
    <div style="width:${size}px;height:${size}px;border-radius:50%;background:${bg};border:2px solid ${l.geocoded ? "#fff" : "rgba(255,255,255,.9)"};${l.geocoded ? "" : "border-style:dashed;"}box-shadow:0 3px 10px rgba(0,0,0,.25);display:flex;align-items:center;justify-content:center;color:#fff;font:800 ${size >= 48 ? 17 : 14}px/1 system-ui,sans-serif">${l.orders}</div>
    <div class="jb-tip">${esc(l.label)}${l.geocoded ? "" : " · 위치 추정"}</div>
  </div>`;
}

/** 축소했을 때 구·동 합계 마커 */
function clusterHtml(c: Cluster, max: number) {
  const size = sizeFor(c.orders, max, 52, 30);
  return `<div class="jb-mk" style="transform:translate(-50%,-50%);cursor:pointer;display:flex;flex-direction:column;align-items:center">
    <div style="width:${size}px;height:${size}px;border-radius:50%;background:${CLUSTER};border:3px solid rgba(255,255,255,.95);box-shadow:0 4px 14px rgba(0,0,0,.3);display:flex;flex-direction:column;align-items:center;justify-content:center;color:#fff;font:800 ${size >= 66 ? 19 : 16}px/1 system-ui,sans-serif">${c.orders}<span style="font:600 9px/1.2 system-ui;opacity:.85">${c.count}개 단지</span></div>
    <div style="margin-top:4px;white-space:nowrap;background:#fff;color:#1f1f1f;border-radius:6px;padding:2px 8px;font:700 12px/1.3 system-ui,sans-serif;box-shadow:0 2px 6px rgba(0,0,0,.2)">${esc(c.area)}</div>
  </div>`;
}

type Status = "loading" | "ready" | "failed" | "nokey";

export default function OrderMap({
  data,
  periods,
  clientId,
}: {
  data: OrderMapData;
  periods: Record<MapPeriod, string>;
  clientId: string | null;
}) {
  const { locations, totals, period, delivery } = data;
  const box = useRef<HTMLDivElement>(null);
  const mapRef = useRef<NMap | null>(null);
  const drawn = useRef<NMarker[]>([]);
  const [status, setStatus] = useState<Status>(clientId ? "loading" : "nokey");
  const [zoom, setZoom] = useState(14);
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const selected = locations.find((l) => l.key === selectedKey) ?? null;
  const clusters = useMemo(() => buildClusters(locations), [locations]);
  const maxOrders = Math.max(1, ...locations.map((l) => l.orders));
  const maxCluster = Math.max(1, ...clusters.map((c) => c.orders));
  const href = (p: MapPeriod, d: MapDeliveryFilter) => `/admin/analytics/map?period=${p}${d === "dawn" ? "&delivery=dawn" : ""}`;

  // 인증 실패(Web 서비스 URL 미등록 등) 시 네이버가 호출 + 로드 시간 초과
  useEffect(() => {
    if (!clientId) return;
    window.navermap_authFailure = () => setStatus("failed");
    const t = setTimeout(() => setStatus((s) => (s === "loading" && !window.naver?.maps ? "failed" : s)), 10_000);
    return () => clearTimeout(t);
  }, [clientId]);

  /** 지도 만들기 + 주문 단지가 한눈에 들어오게 맞춤 (기간·필터가 바뀔 때마다) */
  const init = useCallback(() => {
    const naver = window.naver;
    if (!naver?.maps || !box.current) return;
    const { maps } = naver;
    if (!mapRef.current) {
      const map = new maps.Map(box.current, {
        center: new maps.LatLng(data.home.lat, data.home.lng),
        zoom: 14,
        zoomControl: true,
        zoomControlOptions: { position: maps.Position.RIGHT_CENTER },
        scaleControl: true,
        mapDataControl: false,
      });
      maps.Event.addListener(map, "zoom_changed", () => setZoom(map.getZoom()));
      mapRef.current = map;
    }
    const map = mapRef.current;
    const pts = locations.filter((l) => l.geocoded);
    if (pts.length > 1) {
      const lats = pts.map((l) => l.lat);
      const lngs = pts.map((l) => l.lng);
      map.fitBounds(new maps.LatLngBounds(new maps.LatLng(Math.min(...lats), Math.min(...lngs)), new maps.LatLng(Math.max(...lats), Math.max(...lngs))), {
        top: 90,
        right: 70,
        bottom: 50,
        left: 50,
      });
    } else {
      const c = pts[0] ?? data.home;
      map.setCenter(new maps.LatLng(c.lat, c.lng));
      map.setZoom(pts.length ? 15 : 14);
    }
    setZoom(map.getZoom());
    setStatus("ready");
  }, [locations, data.home]);

  useEffect(() => {
    if (window.naver?.maps) init();
  }, [init]);

  /** 줌에 따라 구·동 합계 ↔ 단지별 마커 다시 그리기 */
  useEffect(() => {
    const naver = window.naver;
    const map = mapRef.current;
    if (status !== "ready" || !naver || !map) return;
    const { maps } = naver;
    for (const m of drawn.current) m.setMap(null);
    drawn.current = [];
    if (zoom <= CLUSTER_MAX_ZOOM && clusters.length > 0) {
      for (const c of clusters) {
        const mk = new maps.Marker({
          position: new maps.LatLng(c.lat, c.lng),
          map,
          icon: { content: clusterHtml(c, maxCluster), anchor: new maps.Point(0, 0) },
          zIndex: 100 + c.orders,
        });
        maps.Event.addListener(mk, "click", () => map.morph(new maps.LatLng(c.lat, c.lng), CLUSTER_MAX_ZOOM + 2));
        drawn.current.push(mk);
      }
    } else {
      for (const l of [...locations].sort((a, b) => a.orders - b.orders)) {
        const mk = new maps.Marker({
          position: new maps.LatLng(l.lat, l.lng),
          map,
          icon: { content: complexHtml(l, maxOrders), anchor: new maps.Point(0, 0) },
          zIndex: 100 + l.orders,
        });
        maps.Event.addListener(mk, "click", () => setSelectedKey(l.key));
        drawn.current.push(mk);
      }
    }
  }, [status, zoom, clusters, locations, maxOrders, maxCluster]);

  function focus(l: MapLocation) {
    setSelectedKey(l.key);
    const naver = window.naver;
    if (naver && mapRef.current) mapRef.current.morph(new naver.maps.LatLng(l.lat, l.lng), Math.max(16, CLUSTER_MAX_ZOOM + 2));
  }

  const dawnRows = locations.filter((l) => l.dawn > 0).sort((a, b) => b.dawn - a.dawn);
  const clustered = zoom <= CLUSTER_MAX_ZOOM;

  return (
    <div className="space-y-6">
      {/* 마커 호버 툴팁 스타일 (마커는 네이버 지도가 그리는 HTML 이라 전역 클래스로) */}
      <style>{`
        .jb-mk .jb-tip{display:none;position:absolute;left:50%;bottom:calc(100% + 6px);transform:translateX(-50%);white-space:nowrap;
          background:#1f1f1f;color:#fff;border-radius:8px;padding:5px 10px;font:600 12px/1.3 system-ui,sans-serif;box-shadow:0 4px 12px rgba(0,0,0,.25);pointer-events:none}
        .jb-mk:hover .jb-tip{display:block}
        .jb-mk:hover > div:first-child{filter:brightness(1.08);transform:scale(1.06);transition:transform .12s}
      `}</style>
      {clientId && (
        <Script
          src={`https://oapi.map.naver.com/openapi/v3/maps.js?ncpKeyId=${encodeURIComponent(clientId)}`}
          strategy="afterInteractive"
          onReady={init}
          onError={() => setStatus("failed")}
        />
      )}

      {/* ===== 전체 지도 뷰 ===== */}
      <div className="relative h-[calc(100vh-230px)] min-h-[650px] overflow-hidden rounded-2xl bg-[#e9ede8] shadow-card">
        <div ref={box} className="h-full w-full" aria-label="아파트 단지별 주문 지도" />

        {/* 상단 플로팅 필터바 */}
        <div className="absolute inset-x-3 top-3 z-20 flex flex-wrap items-center gap-2">
          <nav className="flex rounded-xl bg-white/95 p-1 shadow-lg backdrop-blur" aria-label="기간">
            {(Object.keys(periods) as MapPeriod[]).map((p) => (
              <Link
                key={p}
                href={href(p, delivery)}
                aria-current={p === period ? "page" : undefined}
                className={`rounded-lg px-3 py-1.5 text-sm font-bold ${p === period ? "bg-ink text-white" : "text-sub hover:text-ink"}`}
              >
                {periods[p]}
              </Link>
            ))}
          </nav>
          <nav className="flex rounded-xl bg-white/95 p-1 shadow-lg backdrop-blur" aria-label="배송 유형">
            {(
              [
                ["all", "전체"],
                ["dawn", "🌙 새벽배송만"],
              ] as const
            ).map(([d, label]) => (
              <Link
                key={d}
                href={href(period, d)}
                aria-current={d === delivery ? "page" : undefined}
                className={`rounded-lg px-3 py-1.5 text-sm font-bold ${d === delivery ? "bg-[#039b5a] text-white" : "text-sub hover:text-ink"}`}
              >
                {label}
              </Link>
            ))}
          </nav>
          <div className="flex items-center gap-2 rounded-xl bg-ink/90 px-3.5 py-2 text-sm text-white shadow-lg backdrop-blur">
            <span>
              총 주문 <b className="text-base">{totals.orders.toLocaleString()}</b>건
            </span>
            <span className="text-white/50">|</span>
            <span>{totals.locations}개 단지</span>
            <span className="text-white/50">|</span>
            <span>
              🌙 {totals.dawn} · ⏰ {totals.scheduled} · ⚡ {totals.express}
            </span>
            <span className="hidden text-white/50 sm:inline">|</span>
            <span className="hidden sm:inline">{won(totals.revenue)}</span>
          </div>
        </div>

        {/* 범례 */}
        {status === "ready" && (
          <div className="pointer-events-none absolute bottom-3 left-3 z-20 space-y-1 rounded-xl bg-white/95 px-3 py-2 text-[11px] text-ink shadow-lg">
            <p className="flex items-center gap-1.5">
              <span className="inline-block h-3 w-3 rounded-full" style={{ background: GREEN }} /> 새벽배송 위주 단지
              <span className="ml-2 inline-block h-3 w-3 rounded-full" style={{ background: ORANGE }} /> 지정·즉시 위주
            </p>
            <p className="text-sub">
              {clustered ? "지금은 구·동 합계예요 · 원을 누르거나 확대하면 단지별로 펼쳐져요" : "원 안 숫자 = 주문 건수 · 마우스를 올리면 단지명 · 점선 = 위치 추정"}
            </p>
          </div>
        )}

        {/* 상태 안내 (로딩·실패) */}
        {status !== "ready" && (
          <div className="absolute inset-0 z-10 flex items-center justify-center p-8 text-center">
            {status === "loading" ? (
              <p className="text-sm font-bold text-sub">🗺️ 네이버 지도를 불러오는 중...</p>
            ) : (
              <div className="max-w-md space-y-2 rounded-2xl bg-white/95 p-6 shadow-card">
                <p className="text-lg font-extrabold text-ink">🗺️ 지도를 불러오지 못했어요</p>
                <p className="text-sm leading-relaxed text-sub">
                  {status === "nokey" ? (
                    <>
                      환경변수 <code>NAVER_MAPS_CLIENT_ID</code>(또는 <code>NEXT_PUBLIC_NAVER_MAPS_CLIENT_ID</code>)를 설정해 주세요.
                    </>
                  ) : (
                    <>
                      네이버 클라우드 콘솔 → Maps → Application 의 <b>Web 서비스 URL</b>에 지금 주소(
                      <code>{typeof window !== "undefined" ? window.location.origin : ""}</code>)가 등록돼 있는지 확인해 주세요.
                    </>
                  )}
                </p>
                <p className="text-sm font-bold text-brand">👇 아래 단지별 순위표와 새벽배송 집계표는 그대로 볼 수 있어요.</p>
              </div>
            )}
          </div>
        )}
        {status === "ready" && locations.length === 0 && (
          <div className="pointer-events-none absolute inset-x-0 top-20 z-20 mx-auto w-fit rounded-full bg-white/95 px-4 py-2 text-sm font-bold text-sub shadow-card">
            이 기간에는 주문이 없어요
          </div>
        )}

        {/* 우측 슬라이드 패널: 단지 상세 */}
        <aside
          className={`absolute bottom-3 right-3 top-[68px] z-30 w-[340px] max-w-[calc(100%-24px)] overflow-y-auto rounded-2xl bg-white shadow-2xl transition-transform duration-300 ${
            selected ? "translate-x-0" : "pointer-events-none translate-x-[110%]"
          }`}
          aria-hidden={!selected}
        >
          {selected && <ComplexPanel l={selected} onClose={() => setSelectedKey(null)} />}
        </aside>
      </div>

      {/* ===== 지도가 막혀도 항상 보이는 순위표 + 새벽배송 집계표 ===== */}
      <div className="grid gap-6 lg:grid-cols-[3fr_2fr]">
        <section className="rounded-2xl bg-white p-5 shadow-card">
          <h2 className="font-extrabold text-ink">🏢 아파트 단지별 주문 순위</h2>
          <p className="mb-3 text-xs text-sub">누르면 지도에서 위치와 상세 내역을 보여줘요</p>
          {locations.length === 0 ? (
            <p className="rounded-xl bg-gray-bg py-8 text-center text-sm text-sub">이 기간에는 주문이 없어요</p>
          ) : (
            <ol className="max-h-[420px] space-y-1 overflow-y-auto pr-1">
              {locations.map((l, i) => (
                <li key={l.key}>
                  <button
                    type="button"
                    onClick={() => focus(l)}
                    className={`flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left transition hover:bg-[#EFF8F3] ${selectedKey === l.key ? "bg-[#EFF8F3] ring-1 ring-[#039b5a]/40" : ""}`}
                  >
                    <b className={`w-6 text-center ${i < 3 ? "text-[#039b5a]" : "text-sub"}`}>{i + 1}</b>
                    <span
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-extrabold text-white"
                      style={{ background: isDawnHeavy(l) ? GREEN : ORANGE }}
                    >
                      {l.orders}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-bold text-ink">
                        {l.label}
                        {!l.geocoded && <span className="ml-1 text-[11px] font-normal text-amber-600">위치 추정</span>}
                      </span>
                      <span className="block truncate text-xs text-sub">
                        {l.area} · 새벽 {l.dawn} · 지정 {l.scheduled} · 즉시 {l.express} · {won(l.revenue)}
                      </span>
                    </span>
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
                    <td className="max-w-[220px] truncate py-2 pr-2 font-semibold text-ink">{l.label}</td>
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
      </div>
    </div>
  );
}

function ComplexPanel({ l, onClose }: { l: MapLocation; onClose: () => void }) {
  const stats: [string, string, string][] = [
    ["🌙 새벽배송", `${l.dawn}`, "text-[#039b5a]"],
    ["⏰ 지정시간", `${l.scheduled}`, "text-amber-600"],
    ["⚡ 즉시배송", `${l.express}`, "text-rose-600"],
  ];
  return (
    <div className="space-y-4 p-5">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-xs font-bold text-[#039b5a]">{l.area}</p>
          <h3 className="text-xl font-extrabold leading-snug text-ink">{l.label}</h3>
          <p className="mt-0.5 text-xs text-sub">{l.address}</p>
          {!l.geocoded && <p className="mt-1 text-xs font-semibold text-amber-600">⚠️ 좌표를 찾지 못해 방학역 근처에 표시했어요</p>}
        </div>
        <button type="button" onClick={onClose} className="rounded-full px-2 text-2xl leading-none text-sub hover:text-ink" aria-label="닫기">
          ×
        </button>
      </div>

      <div className="rounded-2xl p-4 text-white" style={{ background: isDawnHeavy(l) ? GREEN : ORANGE }}>
        <p className="text-sm font-semibold text-white/90">총 주문</p>
        <p className="text-4xl font-extrabold">
          {l.orders}
          <span className="text-lg">건</span>
        </p>
        <p className="mt-1 text-sm">누적 매출 <b>{won(l.revenue)}</b></p>
      </div>

      <div className="grid grid-cols-3 gap-2">
        {stats.map(([k, v, c]) => (
          <div key={k} className="rounded-xl bg-gray-bg p-3 text-center">
            <p className="text-[11px] text-sub">{k}</p>
            <p className={`text-xl font-extrabold ${c}`}>{v}</p>
          </div>
        ))}
      </div>

      <div>
        <p className="mb-1.5 text-sm font-bold text-ink">🍱 주요 주문 반찬</p>
        {l.topMenus.length ? (
          <ol className="space-y-1">
            {l.topMenus.map((m, i) => (
              <li key={m.name} className="flex items-center justify-between rounded-lg bg-[#FFF4EC] px-3 py-1.5 text-sm">
                <span className="font-semibold text-ink">
                  <b className="mr-1.5 text-brand">{i + 1}</b>
                  {m.name}
                </span>
                <span className="text-xs font-bold text-sub">{m.qty}개</span>
              </li>
            ))}
          </ol>
        ) : (
          <p className="text-xs text-sub">-</p>
        )}
      </div>
      <p className="text-xs text-sub">최근 주문 {l.lastOrderAt}</p>
    </div>
  );
}
