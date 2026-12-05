import { getOrdersForDate, todayKST, tomorrowKST } from "@/lib/db";
import { DELIVERY_TYPES } from "@/lib/delivery";
import { ORDER_STATUSES, PAYMENT_METHODS } from "@/lib/menu-constants";
import OrderStatusSelect from "./OrderStatusSelect";

export default async function OrdersTab({ searchParams }: PageProps<"/admin/orders">) {
  const sp = await searchParams;
  const tomorrow = tomorrowKST();
  const today = todayKST();
  const date = typeof sp.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(sp.date) ? sp.date : tomorrow;
  const orders = await getOrdersForDate(date);
  const active = orders.filter((o) => o.status !== "cancelled");

  const counts = Object.entries(ORDER_STATUSES).map(([k, label]) => ({
    label,
    n: orders.filter((o) => o.status === k).length,
  }));
  const byType = (Object.keys(DELIVERY_TYPES) as (keyof typeof DELIVERY_TYPES)[]).map((t) => ({
    t,
    n: active.filter((o) => o.delivery_type === t).length,
  }));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 rounded-2xl bg-white p-6 shadow-card">
        <div>
          <h2 className="text-xl font-extrabold text-ink">
            🚚 {date === tomorrow ? "내일" : date === today ? "오늘" : date} 배송 주문 <span className="text-brand">{active.length}건</span>
          </h2>
          <p className="mt-1 text-sm text-sub">⚡ 즉시배송 → ⏰ 지정시간(이른 순) → 🌙 새벽배송(우편번호 동선 순)으로 정렬돼요. 즉시배송은 주문한 날짜에 있어요.</p>
        </div>
        <form className="flex items-center gap-2">
          <input type="date" name="date" defaultValue={date} className="rounded-lg border border-line px-3 py-2.5" />
          <button className="rounded-lg bg-ink px-4 py-2.5 font-bold text-white">날짜 보기</button>
          {date !== today && (
            <a href={`/admin/orders?date=${today}`} className="rounded-lg border border-line px-4 py-2.5 font-bold text-sub hover:text-brand">
              오늘
            </a>
          )}
          {date !== tomorrow && (
            <a href="/admin/orders" className="rounded-lg border border-line px-4 py-2.5 font-bold text-sub hover:text-brand">
              내일
            </a>
          )}
        </form>
      </div>

      <div className="flex flex-wrap gap-2">
        {byType.map(({ t, n }) => (
          <span key={t} className={`rounded-full px-3 py-1.5 text-sm font-bold ${DELIVERY_TYPES[t].badge}`}>
            {DELIVERY_TYPES[t].icon} {DELIVERY_TYPES[t].label} {n}
          </span>
        ))}
        <span className="mx-1 border-l border-line" />
        {counts.map((c) => (
          <span key={c.label} className="rounded-full bg-white px-3 py-1.5 text-sm shadow-card">
            {c.label} <b className="text-brand">{c.n}</b>
          </span>
        ))}
      </div>

      {orders.length === 0 ? (
        <p className="rounded-2xl bg-white py-16 text-center text-sub shadow-card">이 날짜에 배송할 주문이 없어요.</p>
      ) : (
        <div className="space-y-4">
          {orders.map((o) => (
            <article
              key={o.id}
              className={`grid gap-5 rounded-2xl bg-white p-6 shadow-card lg:grid-cols-[1fr_1fr_220px] ${
                o.status === "cancelled" ? "opacity-50" : ""
              }`}
            >
              <div className="space-y-1.5">
                <DeliveryBadge o={o} />
                <p className="text-xs text-sub">
                  주문번호 {o.order_no} · {o.created_at} 주문 · 회원 {o.user_login_id}
                </p>
                <p className="text-lg font-extrabold text-ink">
                  {o.recipient_name} <span className="text-base font-semibold text-sub">{o.recipient_phone}</span>
                </p>
                <p className="text-[15px]">
                  [{o.postcode}] {o.address} <b>{o.address_detail}</b>
                </p>
                <div className="flex flex-wrap gap-2 pt-1">
                  <span className="rounded-lg bg-amber-50 px-3 py-1.5 text-sm font-bold text-amber-800">
                    🔑 공동현관 {o.entrance_password ?? "없음 (자유출입)"}
                  </span>
                  <span className="rounded-lg bg-blue-50 px-3 py-1.5 text-sm font-semibold text-blue-800">
                    📞 비상연락 {o.emergency_contact_name ?? "-"} {o.emergency_contact_phone ?? ""}
                  </span>
                </div>
                {o.door_location && <p className="text-sm font-semibold text-ink">📦 놓을 곳: {o.door_location}</p>}
                {o.delivery_note && <p className="text-sm text-sub">📝 {o.delivery_note}</p>}
              </div>

              <div className="text-sm">
                <p className="mb-1 font-bold text-ink">주문 반찬</p>
                <ul className="space-y-0.5 text-sub">
                  {o.items.map((it, i) => (
                    <li key={i}>
                      {it.name} × {it.qty}
                    </li>
                  ))}
                </ul>
                <div className="mt-2 space-y-0.5 border-t border-line pt-2 text-xs text-sub">
                  <p className="flex justify-between"><span>반찬</span><span>{(o.total_amount - o.delivery_fee).toLocaleString()}원</span></p>
                  <p className="flex justify-between">
                    <span>배송비 ({DELIVERY_TYPES[o.delivery_type].label})</span>
                    <span className={o.delivery_fee ? "font-bold text-ink" : "text-green-700"}>{o.delivery_fee ? `+${o.delivery_fee.toLocaleString()}원` : "무료"}</span>
                  </p>
                </div>
                <p className="mt-1 flex flex-wrap items-center gap-2 font-bold text-brand">
                  {o.total_amount.toLocaleString()}원
                  <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${PAYMENT_METHODS[o.payment_method].cls}`}>
                    {o.payment_method === "card" ? "💳 " : "🪙 "}
                    {PAYMENT_METHODS[o.payment_method].label}
                  </span>
                  {o.used_mileage > 0 && <span className="text-xs font-normal text-sub">(마일리지 {o.used_mileage.toLocaleString()}P 차감)</span>}
                </p>
              </div>

              <OrderStatusSelect orderId={o.id} status={o.status} />
            </article>
          ))}
        </div>
      )}
    </div>
  );
}

function DeliveryBadge({ o }: { o: { delivery_type: keyof typeof DELIVERY_TYPES; delivery_window: string; scheduled_at: string | null; created_at: string } }) {
  const t = DELIVERY_TYPES[o.delivery_type];
  const when =
    o.delivery_type === "scheduled" ? `희망 ${o.scheduled_at}` : o.delivery_type === "express" ? `${o.created_at} 주문 → 즉시 출발` : o.delivery_window;
  return (
    <p className="flex flex-wrap items-center gap-2">
      <span className={`rounded-lg px-3 py-1 text-sm font-extrabold ${t.badge}`}>
        {t.icon} {t.label}
      </span>
      <b className="text-sm text-ink">{when}</b>
    </p>
  );
}
