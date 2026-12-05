import { getMembers, getMileageRequests } from "@/lib/db";
import { PAYMENT_METHODS } from "@/lib/menu-constants";
import MileageButtons from "./MileageButtons";

const STATUS = {
  pending: { label: "승인 대기", cls: "bg-amber-100 text-amber-800" },
  approved: { label: "승인 완료", cls: "bg-green-100 text-green-800" },
  rejected: { label: "거절", cls: "bg-red-100 text-red-700" },
};

function PayBadge({ method }: { method: keyof typeof PAYMENT_METHODS }) {
  const m = PAYMENT_METHODS[method];
  return (
    <span className={`ml-2 inline-block rounded-full px-2 py-0.5 align-middle text-xs font-bold ${m.cls}`}>
      {method === "card" ? "💳 " : "🏦 "}
      {m.label}
    </span>
  );
}

export default async function MembersTab({ searchParams }: PageProps<"/admin/members">) {
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim().slice(0, 50) : "";
  const [requests, members] = await Promise.all([getMileageRequests(), getMembers(q)]);
  const pending = requests.filter((r) => r.status === "pending");
  const done = requests.filter((r) => r.status !== "pending").slice(0, 30);

  return (
    <div className="space-y-10">
      {/* ---------------- 충전 신청 ---------------- */}
      <section className="space-y-4">
        <h2 className="text-xl font-extrabold text-ink">
          💰 마일리지 충전 신청 <span className="text-brand">승인 대기 {pending.length}건</span>
        </h2>
        <p className="text-sm text-sub">입금을 확인한 뒤 &apos;승인&apos;을 누르면 회원 잔액에 충전금 + 보너스가 즉시 더해져요.</p>

        {pending.length === 0 ? (
          <p className="rounded-2xl bg-white py-10 text-center text-sub shadow-card">처리할 충전 신청이 없어요. 👍</p>
        ) : (
          <div className="space-y-3">
            {pending.map((r) => (
              <div key={r.id} className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border-2 border-amber-200 bg-white p-5 shadow-card">
                <div>
                  <p className="text-lg font-extrabold text-ink">
                    {r.user_name} <span className="text-sm font-normal text-sub">({r.user_login_id})</span>
                    <PayBadge method={r.payment_method} />
                  </p>
                  <p className="text-sm text-sub">
                    신청 {r.requested_at} · 입금자명 <b className="text-ink">{r.depositor_name ?? r.user_name}</b> · 현재 잔액 {r.current_balance.toLocaleString()}P
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-2xl font-extrabold text-ink">{r.amount.toLocaleString()}원 입금</p>
                  <p className="text-sm text-brand">
                    + 보너스 {r.bonus_amount.toLocaleString()}P ({Number(r.bonus_rate)}%) = 총 {(r.amount + r.bonus_amount).toLocaleString()}P 적립
                  </p>
                </div>
                <MileageButtons requestId={r.id} name={r.user_name} credit={r.amount + r.bonus_amount} />
              </div>
            ))}
          </div>
        )}

        {done.length > 0 && (
          <details open className="rounded-2xl bg-white p-5 shadow-card">
            <summary className="cursor-pointer font-bold text-ink">
              최근 충전 내역 ({done.length}건) <span className="text-sm font-normal text-sub">· 카드 충전은 결제 즉시 자동 승인돼요</span>
            </summary>
            <table className="mt-4 w-full text-sm">
              <thead className="text-left text-sub">
                <tr><th className="py-2">회원</th><th>결제 수단</th><th>충전금</th><th>보너스</th><th>상태</th><th>처리일시</th></tr>
              </thead>
              <tbody>
                {done.map((r) => (
                  <tr key={r.id} className="border-t border-line">
                    <td className="py-2">{r.user_name}</td>
                    <td><PayBadge method={r.payment_method} /></td>
                    <td>{r.amount.toLocaleString()}원</td>
                    <td>{r.bonus_amount.toLocaleString()}P</td>
                    <td>
                      <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${STATUS[r.status].cls}`}>
                        {r.status === "approved" && r.payment_method === "card" ? "자동 승인" : STATUS[r.status].label}
                      </span>
                    </td>
                    <td className="text-sub">{r.processed_at}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </details>
        )}
      </section>

      {/* ---------------- 회원 목록 ---------------- */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 className="text-xl font-extrabold text-ink">👥 회원 목록 ({members.length}명)</h2>
          <form className="flex gap-2">
            <input name="q" defaultValue={q} placeholder="이름·아이디·전화번호 검색" className="w-64 rounded-lg border border-line px-3 py-2.5" />
            <button className="rounded-lg bg-ink px-4 py-2.5 font-bold text-white">검색</button>
          </form>
        </div>

        {members.length === 0 ? (
          <p className="rounded-2xl bg-white py-10 text-center text-sub shadow-card">{q ? "검색 결과가 없어요." : "아직 가입한 회원이 없어요."}</p>
        ) : (
          <div className="overflow-x-auto rounded-2xl bg-white shadow-card">
            <table className="w-full min-w-[900px] text-sm">
              <thead className="bg-gray-bg text-left text-sub">
                <tr>
                  <th className="px-4 py-3">이름 / 아이디</th>
                  <th>연락처</th>
                  <th>배송지</th>
                  <th>🔑 공동현관</th>
                  <th>비상연락망</th>
                  <th className="pr-4 text-right">마일리지</th>
                </tr>
              </thead>
              <tbody>
                {members.map((m) => (
                  <tr key={m.id} className="border-t border-line align-top">
                    <td className="px-4 py-3">
                      <b>{m.name}</b>
                      <br />
                      <span className="text-xs text-sub">{m.login_id} · {m.created_at} 가입</span>
                    </td>
                    <td className="py-3">{m.phone}</td>
                    <td className="py-3">
                      [{m.postcode}] {m.address}
                      <br />
                      {m.address_detail}
                    </td>
                    <td className="py-3 font-bold text-amber-800">{m.entrance_password ?? "-"}</td>
                    <td className="py-3">{m.emergency_contact_name ?? "-"} {m.emergency_contact_phone}</td>
                    <td className="py-3 pr-4 text-right font-extrabold text-brand">{m.mileage_balance.toLocaleString()}P</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
