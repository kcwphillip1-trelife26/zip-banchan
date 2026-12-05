import Link from "next/link";
import { getMyMileageRequests, getMyOrders, getSiteSettings } from "@/lib/db";
import type { MyOrder } from "@/lib/db";
import { DELIVERY_TYPES, formatKoreanDate } from "@/lib/delivery";
import { ORDER_STATUSES, PAYMENT_METHODS } from "@/lib/menu-constants";
import { requireUser } from "@/lib/user-auth";
import ChargeForm from "./ChargeForm";

export const metadata = { title: "마이페이지 | 집반찬" };

const REQ = {
  pending: { label: "입금 확인 중", cls: "bg-amber-100 text-amber-800" },
  approved: { label: "적립 완료", cls: "bg-green-100 text-green-800" },
  rejected: { label: "반려", cls: "bg-red-100 text-red-700" },
};

function whenText(o: MyOrder) {
  if (o.delivery_type === "express") return "주문이 접수되면 바로 조리해서 출발할게요! ⚡";
  if (o.delivery_type === "scheduled") return `${formatKoreanDate(o.delivery_date)} ${o.delivery_window.slice(0, 5)}에 맞춰 배송해 드릴게요.`;
  return `${formatKoreanDate(o.delivery_date)} 새벽 ${o.delivery_window} 사이에 문 앞으로 배송해 드릴게요.`;
}

export default async function MyPage({ searchParams }: PageProps<"/mypage">) {
  const user = await requireUser("/mypage");
  const [settings, orders, requests, sp] = await Promise.all([
    getSiteSettings(),
    getMyOrders(user.id),
    getMyMileageRequests(user.id),
    searchParams,
  ]);
  const ordered = typeof sp.ordered === "string" ? orders.find((o) => o.order_no === sp.ordered) : undefined;

  return (
    <div className="mx-auto max-w-4xl space-y-8 px-5 py-12">
      {ordered && (
        <div className="rounded-3xl bg-green-50 p-6 text-green-900">
          <p className="text-xl font-extrabold">🎉 주문이 완료되었어요!</p>
          <p className="mt-1">
            {whenText(ordered)} (주문번호 {ordered.order_no})
          </p>
        </div>
      )}

      <section className="flex flex-col justify-between gap-4 rounded-3xl bg-gradient-to-r from-[#FF8A3D] to-[#FF6F0F] p-7 text-white sm:flex-row sm:items-center">
        <div>
          <p className="font-bold text-white/90">{user.name}님의 마일리지</p>
          <p className="mt-1 text-4xl font-extrabold">{user.mileage_balance.toLocaleString()}<span className="text-2xl">P</span></p>
        </div>
        <Link href="/#menu" className="rounded-full bg-white px-6 py-3 text-center font-extrabold text-[#FF6F0F]">반찬 주문하러 가기 →</Link>
      </section>

      <section id="charge" className="scroll-mt-28 space-y-4 rounded-3xl border border-line bg-white p-6">
        <div>
          <h2 className="text-xl font-extrabold text-ink">💰 마일리지 충전 신청</h2>
          <p className="mt-1 text-sm text-sub">
            계좌이체로 입금해 주시면 사장님 확인 후 <b className="text-brand">{Number(settings.mileage_bonus_rate)}% 보너스</b>와 함께 적립돼요.
          </p>
        </div>
        <ChargeForm
          rate={Number(settings.mileage_bonus_rate)}
          defaultDepositor={user.name}
          account={{
            bank_name: settings.bank_name,
            bank_account_number: settings.bank_account_number,
            bank_account_holder: settings.bank_account_holder,
          }}
        />

        {requests.length > 0 && (
          <ul className="divide-y divide-line border-t border-line pt-2 text-sm">
            {requests.map((r, i) => (
              <li key={i} className="flex items-center justify-between gap-3 py-2.5">
                <span className="text-sub">{r.requested_at}</span>
                <span className="flex-1 font-semibold text-ink">
                  {r.amount.toLocaleString()}원 + 보너스 {r.bonus_amount.toLocaleString()}P
                  <span className="ml-1.5 text-xs font-normal text-sub">· {PAYMENT_METHODS[r.payment_method].label}</span>
                  {r.status === "rejected" && r.admin_memo && <span className="ml-2 text-xs text-red-500">({r.admin_memo})</span>}
                </span>
                <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${REQ[r.status].cls}`}>{REQ[r.status].label}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="space-y-4 rounded-3xl border border-line bg-white p-6">
        <h2 className="text-xl font-extrabold text-ink">📦 주문 내역</h2>
        {orders.length === 0 ? (
          <p className="py-8 text-center text-sub">아직 주문 내역이 없어요.</p>
        ) : (
          <ul className="space-y-3">
            {orders.map((o) => (
              <li key={o.order_no} className="rounded-2xl bg-gray-bg p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-bold text-ink">
                    <span className={`mr-2 rounded-md px-2 py-0.5 text-xs ${DELIVERY_TYPES[o.delivery_type].badge}`}>
                      {DELIVERY_TYPES[o.delivery_type].icon} {DELIVERY_TYPES[o.delivery_type].label}
                    </span>
                    {o.delivery_type === "express" ? `${o.created_at} 주문` : `${formatKoreanDate(o.delivery_date)} ${o.delivery_type === "dawn" ? "새벽 " : ""}${o.delivery_window}`}
                  </p>
                  <span className="rounded-full bg-white px-3 py-1 text-xs font-bold text-brand">{ORDER_STATUSES[o.status]}</span>
                </div>
                <p className="mt-1 text-sm text-sub">{o.items.map((i) => `${i.name} ×${i.qty}`).join(", ")}</p>
                <p className="mt-1 text-sm">
                  <b>{o.total_amount.toLocaleString()}{o.payment_method === "card" ? "원" : "P"}</b>
                  {o.delivery_fee > 0 && <span className="ml-1 text-xs text-sub">(배송비 {o.delivery_fee.toLocaleString()}원 포함)</span>} <span className="text-xs text-sub">({PAYMENT_METHODS[o.payment_method].label})</span> <span className="text-xs text-sub">· {o.order_no} · {o.created_at} 주문</span>
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="rounded-3xl border border-line bg-white p-6 text-sm">
        <h2 className="mb-2 text-lg font-extrabold text-ink">🏠 배송 정보</h2>
        <p>[{user.postcode}] {user.address} {user.address_detail}</p>
        <p className="text-sub">
          공동현관 {user.has_entrance_password ? "비밀번호 등록됨 🔒" : "자유 출입"} · 놓을 곳 {user.door_location ?? "-"} · 비상연락 {user.emergency_contact_name ?? "-"} {user.emergency_contact_phone ?? ""}
        </p>
      </section>
    </div>
  );
}
