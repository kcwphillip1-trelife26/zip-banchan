import Link from "next/link";
import { getAnalytics, isPeriod, PERIODS, type Period } from "@/lib/analytics";
import { BarList, Card, Empty, Heatmap, HourChart, Kpi, ShareBar } from "./Charts";
import SubNav from "./SubNav";

const won = (n: number) => `${n.toLocaleString()}원`;
const WEEK = ["일", "월", "화", "수", "목", "금", "토"];

export default async function AnalyticsTab({ searchParams }: PageProps<"/admin/analytics">) {
  const sp = await searchParams;
  const period: Period = isPeriod(sp.period) ? sp.period : "all";
  const a = await getAnalytics(period);
  const k = a.kpi;
  const weekRows = [1, 2, 3, 4, 5, 6, 0].map((d) => ({ d, n: a.weekday[d] }));
  const weekTotal = a.weekday.reduce((s, n) => s + n, 0);

  return (
    <div className="space-y-6">
      <SubNav active="summary" />
      {/* 제목 + 기간 필터 */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-ink">📊 고객·주문 분석</h1>
          <p className="mt-1 text-sm text-sub">
            결제 완료된 주문 기준 (결제 대기·취소 제외) · 한국 시간 · {new Date(a.generatedAt).toLocaleString("ko-KR", { timeZone: "Asia/Seoul" })} 집계
          </p>
        </div>
        <nav className="flex rounded-xl bg-white p-1 shadow-card" aria-label="기간">
          {(Object.keys(PERIODS) as Period[]).map((p) => (
            <Link
              key={p}
              href={p === "all" ? "/admin/analytics" : `/admin/analytics?period=${p}`}
              aria-current={p === period ? "page" : undefined}
              className={`rounded-lg px-4 py-2 text-sm font-bold ${p === period ? "bg-ink text-white" : "text-sub hover:text-ink"}`}
            >
              {PERIODS[p]}
            </Link>
          ))}
        </nav>
      </div>

      {/* 자동 인사이트 */}
      <div className="rounded-2xl bg-gradient-to-r from-[#FFF4EC] to-[#FFFBF5] p-5 ring-1 ring-[#F3E4D3]">
        <p className="mb-2 text-sm font-extrabold text-brand">💡 {PERIODS[period]} 한눈에 보기</p>
        <ul className="space-y-1.5 text-[15px] leading-relaxed text-ink">
          {a.insights.map((t) => (
            <li key={t}>• {t}</li>
          ))}
        </ul>
      </div>

      {/* 요약 KPI */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        <Kpi label="총 매출액" value={won(k.revenue)} sub={k.deliveryFeeRevenue ? `배송비 ${won(k.deliveryFeeRevenue)} 포함` : "배송비 매출 없음"} />
        <Kpi label="총 주문 수" value={`${k.orders.toLocaleString()}건`} sub={`주문한 회원 ${k.buyers}명`} />
        <Kpi label="평균 객단가" value={won(k.avgOrderValue)} sub="주문 1건당 평균 결제액" />
        <Kpi label="전체 회원 수" value={`${k.members.toLocaleString()}명`} sub={period === "all" ? `구매 전환 ${k.members ? Math.round((k.buyers / k.members) * 100) : 0}%` : `${PERIODS[period]} 신규 ${k.newMembers}명`} />
        <Kpi
          label="마일리지 결제 비율"
          value={`${Math.round(k.mileageOrderRatio * 100)}%`}
          sub={`주문 건수 기준 · 금액 기준 ${Math.round(k.mileageRevenueRatio * 100)}%`}
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="📍 주문 지역 TOP 10" desc="배송지 주소의 구·동 기준 · 괄호 안은 주문이 많은 건물(단지)">
          <BarList
            rows={a.regions.map((r) => ({
              key: r.area,
              label: r.area,
              sub: r.complexes.length ? `(${r.complexes.map((c) => `${c.name} ${c.orders}`).join(", ")})` : undefined,
              value: r.orders,
              valueText: `${r.orders}건 · ${won(r.revenue)}`,
              tip: `${r.area}: ${r.orders}건, ${won(r.revenue)}`,
            }))}
          />
        </Card>

        <Card title="🍱 인기 반찬 TOP 10" desc="판매 수량 순 · 매출은 할인가 기준(배송비 제외)">
          <BarList
            rows={a.topMenus.map((m) => ({
              key: m.menu_id,
              label: m.name,
              sub: `${m.category}${m.reviews ? ` · ★${m.rating?.toFixed(1)} (${m.reviews})` : ""}`,
              value: m.qty,
              valueText: `${m.qty.toLocaleString()}개 · ${won(m.revenue)}`,
              tip: `${m.name}: ${m.qty}개 판매, ${won(m.revenue)}${m.reviews ? `, 평균 별점 ${m.rating}` : ""}`,
            }))}
          />
        </Card>

        <Card title="🗂️ 카테고리별 판매 비중" desc="반찬 매출 기준">
          <BarList
            rows={a.categories.map((c) => ({
              key: c.category,
              label: c.category,
              sub: `${c.qty.toLocaleString()}개`,
              value: c.revenue,
              valueText: `${Math.round(c.share * 100)}% · ${won(c.revenue)}`,
              tip: `${c.category}: 매출 ${won(c.revenue)} (${Math.round(c.share * 100)}%), ${c.qty}개`,
            }))}
          />
        </Card>

        <Card title="📅 요일별 주문" desc="월요일부터">
          {weekTotal ? (
            <BarList
              rows={weekRows.map(({ d, n }) => ({
                key: d,
                label: `${WEEK[d]}요일`,
                value: n,
                valueText: `${n}건`,
                tip: `${WEEK[d]}요일: ${n}건 (${Math.round((n / weekTotal) * 100)}%)`,
              }))}
            />
          ) : (
            <Empty />
          )}
        </Card>
      </div>

      <Card title="⏰ 시간대별 주문 (0~23시)" desc="가장 진한 막대가 주문이 가장 많은 시간이에요 · 막대에 마우스를 올리면 건수가 보여요">
        <HourChart hourly={a.hourly} />
      </Card>

      <Card title="🔥 요일 × 시간 주문 히트맵" desc="칸이 진할수록 주문이 몰리는 시간이에요">
        <Heatmap heatmap={a.heatmap} />
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="🚚 배송 방식 비율" desc="주문 건수 기준">
          <ShareBar rows={a.delivery.map((d) => ({ key: d.type, label: d.label, orders: d.orders, revenue: d.revenue, share: d.share }))} />
        </Card>
        <Card title="💳 결제 수단 비율" desc="주문 건수 기준">
          <ShareBar rows={a.payment.map((p) => ({ key: p.method, label: p.label, orders: p.orders, revenue: p.revenue, share: p.share }))} />
        </Card>
      </div>

      <Card title="👑 단골 고객 TOP 5" desc="누적 주문 횟수 → 결제 금액 순">
        {a.vips.length ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-sm">
              <thead className="text-left text-xs text-sub">
                <tr className="border-b border-line">
                  <th className="py-2 pr-3">순위</th>
                  <th className="pr-3">회원</th>
                  <th className="pr-3">지역</th>
                  <th className="pr-3 text-right">주문</th>
                  <th className="pr-3 text-right">누적 결제</th>
                  <th className="text-right">최근 주문</th>
                </tr>
              </thead>
              <tbody>
                {a.vips.map((v, i) => (
                  <tr key={v.user_id} className="border-b border-line last:border-0">
                    <td className="py-3 pr-3 font-extrabold text-brand">{i === 0 ? "🥇" : i === 1 ? "🥈" : i === 2 ? "🥉" : i + 1}</td>
                    <td className="pr-3">
                      <Link href={`/admin/members?q=${encodeURIComponent(v.login_id)}`} className="font-bold text-ink hover:text-brand">{v.name}</Link>
                      <span className="ml-1 text-xs text-sub">{v.login_id}</span>
                    </td>
                    <td className="pr-3 text-sub">{v.area || "-"}</td>
                    <td className="pr-3 text-right font-bold">{v.orders}회</td>
                    <td className="pr-3 text-right font-bold">{won(v.spent)}</td>
                    <td className="text-right text-sub">{v.last_order}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty />
        )}
      </Card>

      <p className="text-xs text-sub">
        같은 데이터를 JSON 으로: <code className="rounded bg-gray-bg px-1.5 py-0.5">/api/admin/analytics?period={period}</code>
      </p>
    </div>
  );
}
