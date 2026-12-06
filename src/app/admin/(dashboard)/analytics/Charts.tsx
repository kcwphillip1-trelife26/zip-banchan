/**
 * 가벼운 Tailwind 차트 (라이브러리 없음, 서버 렌더링).
 * - 크기(매출·건수) = 한 가지 색(브랜드 주황)의 막대
 * - 비율(배송 방식·결제 수단) = 고정 순서 범주 색 + 범례(이름·건수·%)를 항상 함께 표시
 * - 막대·칸에 마우스를 올리면 정확한 값(title 툴팁)
 */

export const SERIES = ["#2a78d6", "#eb6834", "#1baf7a"]; // 범주 색 (검증된 순서, 순서 고정)
const won = (n: number) => `${n.toLocaleString()}원`;
const pctText = (r: number) => `${Math.round(r * 100)}%`;

export function Card({ title, desc, children, className = "" }: { title: string; desc?: string; children: React.ReactNode; className?: string }) {
  return (
    <section className={`rounded-2xl bg-white p-6 shadow-card ${className}`}>
      <h2 className="text-lg font-extrabold text-ink">{title}</h2>
      {desc && <p className="mt-0.5 text-xs text-sub">{desc}</p>}
      <div className="mt-4">{children}</div>
    </section>
  );
}

export function Empty({ text = "아직 데이터가 없어요" }: { text?: string }) {
  return <p className="rounded-xl bg-gray-bg py-10 text-center text-sm text-sub">{text}</p>;
}

export function Kpi({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-2xl bg-white p-5 shadow-card">
      <p className="text-sm font-semibold text-sub">{label}</p>
      <p className="mt-1 text-2xl font-extrabold tracking-tight text-ink">{value}</p>
      {sub && <p className="mt-1 text-xs text-sub">{sub}</p>}
    </div>
  );
}

/** 가로 막대 목록: 순위 · 이름 · 막대 · 값 */
export function BarList({
  rows,
}: {
  rows: { key: string | number; label: React.ReactNode; sub?: React.ReactNode; value: number; valueText: string; tip: string }[];
}) {
  if (!rows.length) return <Empty />;
  const max = Math.max(...rows.map((r) => r.value), 1);
  return (
    <ol className="space-y-3">
      {rows.map((r, i) => (
        <li key={r.key} title={r.tip} className="group">
          <div className="mb-1 flex items-baseline justify-between gap-3 text-sm">
            <span className="min-w-0 truncate">
              <b className="mr-1.5 inline-block w-5 text-right text-sub">{i + 1}</b>
              <span className="font-bold text-ink">{r.label}</span>
              {r.sub && <span className="ml-1.5 text-xs text-sub">{r.sub}</span>}
            </span>
            <span className="shrink-0 font-semibold text-ink">{r.valueText}</span>
          </div>
          <div className="ml-6 h-2.5 rounded-full bg-gray-bg">
            <div
              className="h-full rounded-full bg-brand transition-[filter] group-hover:brightness-90"
              style={{ width: `${Math.max(2, (r.value / max) * 100)}%` }}
            />
          </div>
        </li>
      ))}
    </ol>
  );
}

/** 0~23시 세로 막대 (주문이 가장 많은 2시간 구간은 진하게 + 라벨) */
export function HourChart({ hourly }: { hourly: number[] }) {
  const total = hourly.reduce((s, n) => s + n, 0);
  if (!total) return <Empty />;
  const max = Math.max(...hourly);
  return (
    <div>
      <div className="flex h-40 items-end gap-[2px] border-b border-line">
        {hourly.map((n, h) => (
          <div key={h} className="group relative flex h-full flex-1 items-end" title={`${h}시: ${n}건 (${pctText(n / total)})`}>
            <div
              className={`w-full rounded-t-[4px] ${n === max ? "bg-brand" : "bg-brand/45"} group-hover:bg-brand`}
              style={{ height: n ? `${Math.max(4, (n / max) * 100)}%` : "0" }}
            />
            {n === max && <span className="absolute -top-5 left-1/2 -translate-x-1/2 text-[11px] font-bold text-ink">{n}</span>}
          </div>
        ))}
      </div>
      <div className="mt-1 flex text-[10px] text-sub">
        {hourly.map((_, h) => (
          <span key={h} className="flex-1 text-center">{h % 3 === 0 ? h : ""}</span>
        ))}
      </div>
    </div>
  );
}

const WEEK = ["일", "월", "화", "수", "목", "금", "토"];
const ORDER = [1, 2, 3, 4, 5, 6, 0]; // 월요일부터

/** 요일 × 시간 히트맵 (진할수록 주문 많음, 한 가지 색의 진하기) */
export function Heatmap({ heatmap }: { heatmap: number[][] }) {
  const max = Math.max(...heatmap.flat());
  if (!max) return <Empty />;
  return (
    <div className="overflow-x-auto">
      <div className="min-w-[560px]">
        {ORDER.map((d) => (
          <div key={d} className="flex items-center gap-[2px] py-[1px]">
            <span className="w-6 shrink-0 text-xs font-bold text-sub">{WEEK[d]}</span>
            {heatmap[d].map((n, h) => (
              <div
                key={h}
                title={`${WEEK[d]}요일 ${h}시: ${n}건`}
                className="h-6 flex-1 rounded-[3px] ring-brand hover:ring-2"
                style={{ backgroundColor: n ? `rgba(255, 87, 34, ${0.15 + 0.85 * (n / max)})` : "#f3f1ee" }}
              />
            ))}
          </div>
        ))}
        <div className="flex gap-[2px] pl-6 text-[10px] text-sub">
          {Array.from({ length: 24 }, (_, h) => (
            <span key={h} className="flex-1 text-center">{h % 3 === 0 ? h : ""}</span>
          ))}
        </div>
        <div className="mt-2 flex items-center justify-end gap-1.5 text-[11px] text-sub">
          적음
          {[0.15, 0.35, 0.55, 0.75, 1].map((a) => (
            <span key={a} className="h-3 w-5 rounded-[3px]" style={{ backgroundColor: `rgba(255, 87, 34, ${a})` }} />
          ))}
          많음
        </div>
      </div>
    </div>
  );
}

/** 100% 누적 가로 막대 + 범례 (비율) */
export function ShareBar({ rows }: { rows: { key: string; label: string; orders: number; revenue: number; share: number }[] }) {
  const total = rows.reduce((s, r) => s + r.orders, 0);
  if (!total) return <Empty />;
  return (
    <div className="space-y-4">
      <div className="flex h-8 gap-[2px] overflow-hidden rounded-lg">
        {rows.map((r, i) =>
          r.orders ? (
            <div
              key={r.key}
              title={`${r.label}: ${r.orders}건 (${pctText(r.share)}) · ${won(r.revenue)}`}
              className="flex items-center justify-center text-xs font-bold text-white hover:brightness-95"
              style={{ width: `${r.share * 100}%`, backgroundColor: SERIES[i] }}
            >
              {r.share >= 0.12 ? pctText(r.share) : ""}
            </div>
          ) : null,
        )}
      </div>
      <ul className="space-y-1.5 text-sm">
        {rows.map((r, i) => (
          <li key={r.key} className="flex items-center justify-between gap-3">
            <span className="flex items-center gap-2">
              <span className="h-3 w-3 rounded-sm" style={{ backgroundColor: SERIES[i] }} aria-hidden />
              <span className="font-semibold text-ink">{r.label}</span>
            </span>
            <span className="text-sub">
              <b className="text-ink">{pctText(r.share)}</b> · {r.orders}건 · {won(r.revenue)}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
