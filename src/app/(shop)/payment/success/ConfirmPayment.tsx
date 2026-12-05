"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { cart } from "@/lib/cart-store";

type Result =
  | { ok: true; purpose: "order"; orderNo: string; amount: number; receiptUrl: string | null }
  | { ok: true; purpose: "charge"; amount: number; bonus: number; balance: number; receiptUrl: string | null }
  | { ok: false; message: string; retry?: boolean };

export default function ConfirmPayment({ paymentKey, orderId, amount }: { paymentKey: string; orderId: string; amount: string }) {
  const router = useRouter();
  const [result, setResult] = useState<Result | null>(null);
  const [attempt, setAttempt] = useState(0);
  const sent = useRef(-1);
  const isCharge = orderId.startsWith("JBC-");

  useEffect(() => {
    if (sent.current === attempt) return; // 개발 모드에서 두 번 실행돼도 한 번만 요청
    sent.current = attempt;
    const n = Number(amount);
    if (!paymentKey || !orderId || !Number.isInteger(n)) {
      setTimeout(() => setResult({ ok: false, message: "결제 정보가 올바르지 않아요." }), 0);
      return;
    }
    fetch("/api/payments/confirm", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ paymentKey, orderId, amount: n }),
    })
      .then((r) => r.json() as Promise<Result>)
      .catch(() => ({ ok: false, message: "인터넷 연결을 확인하고 다시 시도해 주세요.", retry: true }) as Result)
      .then((r) => {
        setResult(r);
        if (r.ok) {
          if (r.purpose === "order") cart.clear();
          router.refresh(); // 상단 마일리지 잔액 갱신
        }
      });
  }, [paymentKey, orderId, amount, attempt, router]);

  if (!result) {
    return (
      <div className="space-y-4 rounded-3xl bg-white p-10 text-center shadow-card" aria-live="polite">
        <div className="mx-auto h-12 w-12 animate-spin rounded-full border-4 border-brand/20 border-t-brand" />
        <p className="text-lg font-extrabold text-ink">결제를 확인하고 있어요</p>
        <p className="text-sm text-sub">창을 닫거나 새로고침하지 말고 잠시만 기다려 주세요.</p>
      </div>
    );
  }

  if (!result.ok) {
    return (
      <div className="space-y-4 rounded-3xl bg-white p-10 text-center shadow-card" role="alert">
        <p className="text-5xl">😢</p>
        <p className="text-xl font-extrabold text-ink">결제를 완료하지 못했어요</p>
        <p className="text-sub">{result.message}</p>
        <div className="flex flex-col gap-2 pt-2 sm:flex-row sm:justify-center">
          {result.retry && (
            <button
              type="button"
              onClick={() => {
                setResult(null);
                setAttempt((a) => a + 1);
              }}
              className="rounded-full bg-brand px-6 py-3 font-bold text-white"
            >
              다시 확인하기
            </button>
          )}
          <Link href={isCharge ? "/mypage#charge" : "/checkout"} className="rounded-full border border-line px-6 py-3 font-bold text-ink">
            {isCharge ? "충전 화면으로" : "주문서로 돌아가기"}
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5 rounded-3xl bg-white p-10 text-center shadow-card">
      <p className="text-5xl">🎉</p>
      {result.purpose === "order" ? (
        <>
          <p className="text-2xl font-extrabold text-ink">카드 결제가 완료되었어요!</p>
          <p className="text-sub">
            결제 금액 <b className="text-ink">{result.amount.toLocaleString()}원</b> · 주문번호 <b className="text-ink">{result.orderNo}</b>
          </p>
        </>
      ) : (
        <>
          <p className="text-2xl font-extrabold text-ink">마일리지가 바로 충전되었어요!</p>
          <p className="text-sub">
            {result.amount.toLocaleString()}원 결제 → <b className="text-brand">{(result.amount + result.bonus).toLocaleString()}P 적립</b> (보너스 {result.bonus.toLocaleString()}P)
          </p>
          <p className="rounded-2xl bg-[#FFF4EC] py-3 font-bold text-ink">현재 잔액 {result.balance.toLocaleString()}P</p>
        </>
      )}
      <div className="flex flex-col gap-2 pt-2 sm:flex-row sm:justify-center">
        <Link
          href={result.purpose === "order" ? `/mypage?ordered=${encodeURIComponent(result.orderNo)}` : "/mypage"}
          className="rounded-full bg-brand px-6 py-3 font-bold text-white"
        >
          {result.purpose === "order" ? "주문 내역 보기" : "마이페이지로"}
        </Link>
        {result.receiptUrl && (
          <a href={result.receiptUrl} target="_blank" rel="noopener noreferrer" className="rounded-full border border-line px-6 py-3 font-bold text-ink">
            카드 영수증 ↗
          </a>
        )}
      </div>
    </div>
  );
}
