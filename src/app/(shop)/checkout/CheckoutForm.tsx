"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { cart, useCart, useCartReady } from "@/lib/cart-store";
import {
  DELIVERY_TYPES,
  DOOR_LOCATIONS,
  EXPRESS_HOURS,
  SCHEDULED_RULE,
  checkScheduled,
  deliveryFee,
  isExpressOpen,
  kstDate,
  type DeliveryFees,
  type DeliveryType,
} from "@/lib/delivery";
import type { CurrentUser } from "@/lib/user-auth";
import { placeOrderAction, type OrderInput } from "../user-actions";
import { inputCls, Label, Section } from "../signup/SignupForm";
import { QtyStepper, linePrice, type LivePrice } from "../cart/CartView";
import WeatherNotice from "../_components/WeatherNotice";
import AccountCopyBox, { type BankAccount } from "../_components/AccountCopyBox";
import { prepareCardPaymentAction } from "../payment-actions";
import { openCardPayment } from "@/lib/toss-client";


export default function CheckoutForm({
  user,
  deliverable,
  deliveryLabel,
  prices,
  account,
  deliveryNotice,
  fees,
}: {
  user: CurrentUser;
  deliverable: boolean;
  deliveryLabel: string;
  prices: LivePrice[];
  account: BankAccount;
  deliveryNotice: string;
  fees: DeliveryFees;
}) {
  const router = useRouter();
  const items = useCart();
  const ready = useCartReady();
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  const [payMethod, setPayMethod] = useState<"mileage" | "card">("mileage");
  const [f, setF] = useState({
    delivery_type: "dawn" as DeliveryType,
    scheduled_date: "",
    scheduled_time: "",
    recipient_name: user.name,
    recipient_phone: user.phone,
    door_location: (user.door_location ?? DOOR_LOCATIONS[0]) as (typeof DOOR_LOCATIONS)[number],
    entrance_mode: (user.has_entrance_password ? "saved" : "none") as "saved" | "new" | "none",
    entrance_password: "",
    emergency_contact_name: user.emergency_contact_name ?? "",
    emergency_contact_phone: user.emergency_contact_phone ?? "",
    delivery_note: user.delivery_note ?? "",
  });
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setF((p) => ({ ...p, [k]: e.target.value }));

  // 결제 금액은 서버가 DB 가격·할인율로 다시 계산 — 여기 값은 화면 표시용 (계산 방식은 서버와 같음)
  const priceById = new Map(prices.map((p) => [p.id, p]));
  const lines = items.map((i) => ({ ...i, p: linePrice(i, priceById.get(i.id)) }));
  const unavailable = lines.filter((l) => l.p.gone || l.p.soldOut);
  const total = lines.reduce((s, l) => s + (l.p.gone || l.p.soldOut ? 0 : l.p.unit * l.qty), 0);
  const listTotal = lines.reduce((s, l) => s + (l.p.gone || l.p.soldOut ? 0 : l.p.list * l.qty), 0);
  // 배송 방식: 배송비는 관리자 설정값 (서버도 같은 값으로 다시 계산)
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);
  const expressOpen = isExpressOpen(now);
  const fee = deliveryFee(f.delivery_type, fees);
  const scheduleError = f.delivery_type === "scheduled" ? checkScheduled(f.scheduled_date, f.scheduled_time, now) : null;
  const deliveryError =
    f.delivery_type === "express" && !expressOpen ? `즉시배송은 ${EXPRESS_HOURS.open} ~ ${EXPRESS_HOURS.close}에만 받아요.` : scheduleError;
  const grandTotal = total + fee;

  const shortfall = Math.max(0, grandTotal - user.mileage_balance);
  const validPhone = (v: string) => /^0\d{8,10}$/.test(v.replace(/\D/g, "")); // 서버 검사(order-core phone)와 같은 규칙

  /**
   * 결제하기를 누를 수 없는 이유 (위에서부터 먼저 해결할 것). 비어 있으면 바로 결제 가능.
   * 각 조건은 서로 독립 — 새벽·즉시배송일 때는 지정시간 날짜/시간을 전혀 보지 않음.
   */
  const blockers: { text: string; action?: { href: string; label: string } }[] = [];
  if (!user.address?.trim()) blockers.push({ text: "배송지 주소를 입력해 주세요." });
  else if (!deliverable)
    blockers.push({ text: `배송지(${user.address})가 배송 지역(서울 도봉구·노원구)이 아니에요. 배송 가능한 주소로 가입한 계정으로 주문해 주세요.` });
  if (unavailable.length) blockers.push({ text: `품절·판매 종료된 반찬(${unavailable.map((l) => l.name).join(", ")})을 빼 주세요.` });
  else if (total <= 0) blockers.push({ text: "장바구니에 반찬을 담아 주세요." });
  if (!f.recipient_name.trim()) blockers.push({ text: "받는 분 이름을 입력해 주세요." });
  if (!validPhone(f.recipient_phone)) blockers.push({ text: "받는 분 연락처를 정확히 입력해 주세요." });
  if (!f.emergency_contact_name.trim()) blockers.push({ text: "비상연락처 이름(관계)을 입력해 주세요." });
  if (!validPhone(f.emergency_contact_phone)) blockers.push({ text: "비상연락처 번호를 정확히 입력해 주세요." });
  if (f.entrance_mode === "new" && !f.entrance_password.trim()) blockers.push({ text: "공동현관 비밀번호를 입력하거나 '없음'을 골라 주세요." });
  if (deliveryError) blockers.push({ text: deliveryError });
  if (payMethod === "mileage" && shortfall > 0)
    blockers.push({
      text: `보유 마일리지가 부족합니다 (${shortfall.toLocaleString()}P 부족). 충전하거나 카드 결제를 골라 주세요.`,
      action: { href: "/mypage#charge", label: "충전하기" },
    });
  const canPay = blockers.length === 0 && !pending;

  function pay() {
    if (blockers.length || pending) return;
    setError("");
    const input: OrderInput = { ...f, items: items.map((i) => ({ menu_id: i.id, qty: i.qty })) };
    start(async () => {
      try {
        if (payMethod === "card") {
          // 서버가 DB 가격으로 금액을 정해 결제를 준비 → 그 금액으로만 결제창을 엶
          const prep = await prepareCardPaymentAction({ purpose: "order", order: input });
          if (!prep.ok) return setError(prep.message);
          const r = await openCardPayment(prep);
          if (r && r !== "cancel") setError(r);
          return;
        }
        const r = await placeOrderAction(input);
        if (r.ok && r.orderNo) {
          cart.clear();
          router.push(`/mypage?ordered=${encodeURIComponent(r.orderNo)}`);
        } else {
          setError(r.message || "주문을 처리하지 못했어요. 잠시 후 다시 시도해 주세요.");
        }
      } catch {
        // 네트워크 끊김·서버 재배포 중 등 — 버튼이 멈춘 채로 남지 않도록 안내 후 다시 누를 수 있게
        setError("서버와 연결이 잠시 끊겼어요. 새로고침 후 다시 시도해 주세요.");
      }
    });
  }

  if (!ready) return <div className="h-64 animate-pulse rounded-3xl bg-[#FFFBF5]" aria-label="장바구니 불러오는 중" />;
  if (items.length === 0) {
    return (
      <div className="rounded-3xl bg-[#FFFBF5] py-20 text-center">
        <p className="text-lg font-bold text-ink">장바구니가 비어 있어요</p>
        <Link href="/#menu" className="mt-6 inline-block rounded-full bg-brand px-6 py-3 font-bold text-white">반찬 고르러 가기</Link>
      </div>
    );
  }

  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_360px]">
      <div className="space-y-6">
        {f.delivery_type === "dawn" && <WeatherNotice />}

        <Section title="🏠 배송지" desc={deliveryNotice || undefined}>
          <p className="rounded-xl bg-gray-bg px-4 py-3">
            [{user.postcode}] {user.address} <b>{user.address_detail}</b>
          </p>
          {!deliverable && (
            <p className="rounded-xl bg-red-50 px-4 py-3 text-sm font-bold text-red-600">
              😢 이 주소는 아직 새벽배송 지역(서울 도봉구·노원구)이 아니라 주문할 수 없어요.
            </p>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <Label text="받는 분">
              <input value={f.recipient_name} onChange={set("recipient_name")} className={inputCls} />
            </Label>
            <Label text="받는 분 연락처">
              <input value={f.recipient_phone} onChange={set("recipient_phone")} type="tel" className={inputCls} />
            </Label>
          </div>
        </Section>

        <Section title="🚚 배송 방법 선택">
          <div className="grid gap-2 sm:grid-cols-3" role="radiogroup" aria-label="배송 방법">
            {(Object.keys(DELIVERY_TYPES) as DeliveryType[]).map((t, i) => {
              const info = DELIVERY_TYPES[t];
              const on = f.delivery_type === t;
              const off = t === "express" && !expressOpen;
              const tFee = deliveryFee(t, fees);
              return (
                <button
                  key={t}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  disabled={off}
                  onClick={() => setF((p) => ({ ...p, delivery_type: t }))}
                  className={`flex flex-col items-start gap-1 rounded-2xl border-2 p-4 text-left transition disabled:cursor-not-allowed disabled:opacity-45 ${
                    on ? "border-brand bg-brand/5" : "border-line hover:border-brand/50"
                  }`}
                >
                  <span className={`font-extrabold ${on ? "text-brand" : "text-ink"}`}>
                    {"①②③"[i]} {info.icon} {info.label}
                  </span>
                  <span className="text-xs text-sub">{off ? `지금은 접수 시간이 아니에요 (${EXPRESS_HOURS.open}~${EXPRESS_HOURS.close})` : info.desc}</span>
                  <span className={`mt-1 rounded-full px-2.5 py-0.5 text-sm font-extrabold ${tFee === 0 ? "bg-green-100 text-green-700" : "bg-gray-bg text-ink"}`}>
                    {tFee === 0 ? "무료" : `+${tFee.toLocaleString()}원`}
                  </span>
                </button>
              );
            })}
          </div>

          {f.delivery_type === "dawn" && (
            <p className="rounded-xl bg-indigo-50 px-4 py-3 text-sm text-indigo-900">
              🌙 <b>{deliveryLabel}</b> 새벽 06:00 ~ 09:00 사이에 문 앞으로 배송해 드려요.
            </p>
          )}
          {f.delivery_type === "scheduled" && (
            <div className="space-y-3 rounded-xl bg-amber-50 p-4">
              <p className="text-sm font-bold text-amber-900">⏰ 받고 싶은 날짜와 시간을 골라 주세요</p>
              <div className="grid gap-3 sm:grid-cols-2">
                <Label text="희망 날짜">
                  <input
                    type="date"
                    value={f.scheduled_date}
                    min={kstDate(now)}
                    max={kstDate(now, SCHEDULED_RULE.maxDays)}
                    onChange={set("scheduled_date")}
                    className={inputCls}
                  />
                </Label>
                <Label text="희망 시간">
                  <input
                    type="time"
                    value={f.scheduled_time}
                    min={SCHEDULED_RULE.open}
                    max={SCHEDULED_RULE.close}
                    step={600}
                    onChange={set("scheduled_time")}
                    className={inputCls}
                  />
                </Label>
              </div>
              <p className="text-xs text-amber-800">
                {SCHEDULED_RULE.open} ~ {SCHEDULED_RULE.close} 사이 · 지금부터 {SCHEDULED_RULE.minLeadMin / 60}시간 이후 · {SCHEDULED_RULE.maxDays}일 이내로 고를 수 있어요.
              </p>
              {(f.scheduled_date || f.scheduled_time) && scheduleError && (
                <p role="alert" className="text-sm font-bold text-red-600">⚠️ {scheduleError}</p>
              )}
            </div>
          )}
          {f.delivery_type === "express" && (
            <p className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-900">
              ⚡ 주문이 접수되면 바로 조리해서 출발해요. 받으실 때까지 연락 가능한 번호를 꼭 확인해 주세요.
            </p>
          )}
        </Section>

        <Section title="🔑 문 앞까지" desc="공동현관 비밀번호는 암호화되어 배송 기사님께만 전달돼요.">
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                { v: "saved", label: "가입 때 등록한 비밀번호", disabled: !user.has_entrance_password },
                { v: "new", label: "새로 입력" },
                { v: "none", label: "없음 (자유 출입)" },
              ] as const
            ).map((o) => (
              <button
                key={o.v}
                type="button"
                disabled={"disabled" in o && o.disabled}
                onClick={() => setF((p) => ({ ...p, entrance_mode: o.v }))}
                className={`rounded-xl border px-2 py-3 text-sm font-bold disabled:opacity-40 ${f.entrance_mode === o.v ? "border-brand bg-brand/5 text-brand" : "border-line text-sub"}`}
              >
                {o.label}
              </button>
            ))}
          </div>
          {f.entrance_mode === "new" && (
            <input value={f.entrance_password} onChange={set("entrance_password")} autoComplete="off" placeholder="예) #1234*" className={inputCls} />
          )}
          <Label text="물건 놓을 곳">
            <select value={f.door_location} onChange={set("door_location")} className={inputCls}>
              {DOOR_LOCATIONS.map((d) => (
                <option key={d}>{d}</option>
              ))}
            </select>
          </Label>
          <div className="grid gap-4 sm:grid-cols-2">
            <Label text="비상연락처 이름 (관계)">
              <input value={f.emergency_contact_name} onChange={set("emergency_contact_name")} className={inputCls} />
            </Label>
            <Label text="비상연락처 번호">
              <input value={f.emergency_contact_phone} onChange={set("emergency_contact_phone")} type="tel" className={inputCls} />
            </Label>
          </div>
          <Label text="배송 요청사항 (선택)">
            <input value={f.delivery_note} onChange={set("delivery_note")} maxLength={200} className={inputCls} />
          </Label>
        </Section>
      </div>

      {/* 오른쪽: 주문 요약 + 결제 */}
      <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
        <div className="space-y-3 rounded-3xl border border-line bg-white p-5">
          <h2 className="font-extrabold text-ink">주문 반찬</h2>
          <ul className="space-y-3">
            {lines.map((l) => (
              <li key={l.id} className="flex items-center justify-between gap-2 text-sm">
                <div className="min-w-0">
                  <p className={`font-semibold ${l.p.gone || l.p.soldOut ? "text-gray-400 line-through" : "text-ink"}`}>{l.name}</p>
                  {l.p.gone || l.p.soldOut ? (
                    <button onClick={() => cart.remove(l.id)} className="text-xs font-bold text-red-500">품절 — 빼기</button>
                  ) : (
                    <p className="text-xs">
                      {l.p.rate > 0 && (
                        <>
                          <s className="text-gray-400">{(l.p.list * l.qty).toLocaleString()}원</s>{" "}
                          <b className="text-rose-600">{l.p.rate}%</b>{" "}
                        </>
                      )}
                      <b className="text-ink">{(l.p.unit * l.qty).toLocaleString()}원</b>
                    </p>
                  )}
                </div>
                <QtyStepper id={l.id} qty={l.qty} />
              </li>
            ))}
          </ul>
          <div className="space-y-1.5 border-t border-line pt-3 text-sm">
            {listTotal > total ? (
              <>
                <p className="flex justify-between"><span className="text-sub">정가 합계</span><s className="text-gray-400">{listTotal.toLocaleString()}원</s></p>
                <p className="flex justify-between font-bold text-rose-600"><span>🔥 할인 금액</span><span>-{(listTotal - total).toLocaleString()}원</span></p>
                <p className="flex justify-between"><span className="text-sub">상품 금액 (할인 적용)</span><b>{total.toLocaleString()}원</b></p>
              </>
            ) : (
              <p className="flex justify-between"><span className="text-sub">상품 금액</span><b>{total.toLocaleString()}원</b></p>
            )}
            <p className="flex justify-between">
              <span className="text-sub">배송비 ({DELIVERY_TYPES[f.delivery_type].label})</span>
              {fee === 0 ? <b className="text-green-700">무료</b> : <b>+{fee.toLocaleString()}원</b>}
            </p>
            {payMethod === "mileage" ? (
              <>
                <p className="flex justify-between"><span className="text-sub">보유 마일리지</span><b>{user.mileage_balance.toLocaleString()}P</b></p>
                <p className="flex justify-between pt-2 text-lg"><span className="font-extrabold">결제할 마일리지</span><b className="text-brand">{grandTotal.toLocaleString()}P</b></p>
                <p className="flex justify-between text-sub"><span>결제 후 잔액</span><span>{Math.max(0, user.mileage_balance - grandTotal).toLocaleString()}P</span></p>
              </>
            ) : (
              <p className="flex justify-between pt-2 text-lg"><span className="font-extrabold">카드 결제 금액</span><b className="text-brand">{grandTotal.toLocaleString()}원</b></p>
            )}
          </div>
        </div>

        <div className="space-y-2 rounded-3xl border border-line bg-white p-5" role="radiogroup" aria-label="결제 수단">
          <h2 className="font-extrabold text-ink">결제 수단</h2>
          {(
            [
              { v: "mileage", title: "① 마일리지 결제", desc: `보유 ${user.mileage_balance.toLocaleString()}P에서 차감` },
              { v: "card", title: "② 신용·체크카드 결제", desc: "토스페이먼츠 결제창 · 간편결제 포함" },
            ] as const
          ).map((m) => (
            <button
              key={m.v}
              type="button"
              role="radio"
              aria-checked={payMethod === m.v}
              onClick={() => {
                setPayMethod(m.v);
                setError("");
              }}
              className={`flex w-full items-center gap-3 rounded-2xl border px-4 py-3 text-left ${payMethod === m.v ? "border-brand bg-brand/5" : "border-line"}`}
            >
              <span className={`grid h-5 w-5 shrink-0 place-items-center rounded-full border-2 ${payMethod === m.v ? "border-brand" : "border-gray-300"}`}>
                {payMethod === m.v && <span className="h-2.5 w-2.5 rounded-full bg-brand" />}
              </span>
              <span>
                <span className={`block font-bold ${payMethod === m.v ? "text-brand" : "text-ink"}`}>{m.title}</span>
                <span className="block text-xs text-sub">{m.desc}</span>
              </span>
            </button>
          ))}
        </div>

        {payMethod === "mileage" && shortfall > 0 && (
          <div className="space-y-3 rounded-2xl bg-amber-50 p-4 text-sm text-amber-900">
            <p>
              마일리지가 <b>{shortfall.toLocaleString()}P</b> 부족해요. 아래 계좌로 입금 후 충전 승인을 요청해 주세요.
            </p>
            <AccountCopyBox account={account} size="sm" />
            <Link href="/mypage#charge" className="block rounded-xl bg-amber-500 py-2.5 text-center font-bold text-white">마일리지 충전하러 가기 →</Link>
          </div>
        )}
        {blockers.length > 0 && !pending && (
          <div role="status" aria-live="polite" className="space-y-1.5 rounded-xl bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-900">
            <p className="font-extrabold">결제하기 전에 확인해 주세요</p>
            <ul className="space-y-1">
              {blockers.map((b) => (
                <li key={b.text} className="flex items-start gap-1.5">
                  <span aria-hidden>⚠️</span>
                  <span>
                    {b.text}
                    {b.action && (
                      <Link href={b.action.href} className="ml-1 underline underline-offset-2">
                        {b.action.label} →
                      </Link>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
        {error && <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm font-semibold text-red-600">⚠️ {error}</p>}

        <button type="button" onClick={pay} disabled={!canPay} aria-disabled={!canPay} className="relative z-10 w-full rounded-2xl bg-brand py-4 text-lg font-extrabold text-white shadow-lg hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-40">
          {pending
            ? payMethod === "card"
              ? "결제창 여는 중..."
              : "결제하는 중..."
            : payMethod === "card"
              ? `💳 ${grandTotal.toLocaleString()}원 카드로 결제하기`
              : `${grandTotal.toLocaleString()}P 마일리지로 결제하기`}
        </button>
      </aside>
    </div>
  );
}
