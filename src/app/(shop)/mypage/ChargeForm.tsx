"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { requestChargeAction, type FormResult } from "../user-actions";
import { inputCls } from "../signup/SignupForm";
import AccountCopyBox, { type BankAccount } from "../_components/AccountCopyBox";
import BankShortcuts from "../_components/BankShortcuts";

const PRESETS = [30_000, 50_000, 100_000, 200_000];
const PENDING_KEY = "jb_charge_pending"; // 은행 앱에 다녀오는 동안 충전 창 상태 보관

type Pending = { amount: number; depositor: string };

export default function ChargeForm({
  rate,
  defaultDepositor,
  account,
}: {
  rate: number;
  defaultDepositor: string;
  account: BankAccount;
}) {
  const [amount, setAmount] = useState(100_000);
  const [depositor, setDepositor] = useState(defaultDepositor);
  const [inputError, setInputError] = useState("");
  const [open, setOpen] = useState<Pending | null>(null);
  const [result, setResult] = useState<FormResult | null>(null);
  const [sending, start] = useTransition();
  const dialogRef = useRef<HTMLDivElement>(null);
  const bonus = (n: number) => Math.floor((n * rate) / 100);

  // 은행 앱에서 돌아왔을 때 페이지가 새로 열려도 충전 창을 다시 보여줌
  useEffect(() => {
    const t = setTimeout(() => {
      try {
        const saved = JSON.parse(sessionStorage.getItem(PENDING_KEY) ?? "null") as Pending | null;
        if (saved && saved.amount > 0) setOpen(saved);
      } catch {
        /* 무시 */
      }
    }, 0);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    if (!open) return;
    dialogRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  function amountError() {
    if (!Number.isInteger(amount) || amount < 10_000) return "1만원 이상부터 충전할 수 있어요.";
    if (amount > 1_000_000) return "한 번에 100만원까지 충전할 수 있어요.";
    if (amount % 1000 !== 0) return "충전 금액은 1,000원 단위로 입력해 주세요.";
    return "";
  }

  function startCharge() {
    const err = amountError();
    if (err) return setInputError(err);
    if (!depositor.trim()) return setInputError("입금자명을 입력해 주세요.");
    setInputError("");
    setResult(null);
    const p = { amount, depositor: depositor.trim() };
    sessionStorage.setItem(PENDING_KEY, JSON.stringify(p));
    setOpen(p);
  }

  function close() {
    sessionStorage.removeItem(PENDING_KEY);
    setOpen(null);
    setResult(null);
  }

  function confirmDeposit() {
    if (!open) return;
    const fd = new FormData();
    fd.set("amount", String(open.amount));
    fd.set("depositor_name", open.depositor);
    start(async () => {
      const r = await requestChargeAction(null, fd);
      setResult(r);
      if (r.ok) sessionStorage.removeItem(PENDING_KEY);
    });
  }

  return (
    <>
      {/* 1단계: 금액 입력 */}
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {PRESETS.map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => setAmount(p)}
              className={`rounded-xl border py-3 font-bold ${amount === p ? "border-brand bg-brand/5 text-brand" : "border-line text-ink"}`}
            >
              {(p / 10000).toLocaleString()}만원
            </button>
          ))}
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block">
            <span className="mb-1.5 block text-sm font-bold">충전 금액 (원)</span>
            <input type="number" inputMode="numeric" min={10000} step={1000} value={amount || ""} onChange={(e) => setAmount(Number(e.target.value))} className={inputCls} />
          </label>
          <label className="block">
            <span className="mb-1.5 block text-sm font-bold">입금자명</span>
            <input value={depositor} onChange={(e) => setDepositor(e.target.value)} maxLength={30} className={inputCls} />
          </label>
        </div>
        <p className="rounded-xl bg-gray-bg px-4 py-3 text-sm">
          {(amount || 0).toLocaleString()}원 입금 → <b className="text-brand">{((amount || 0) + bonus(amount || 0)).toLocaleString()}P 적립</b> (보너스 {bonus(amount || 0).toLocaleString()}P)
        </p>
        {inputError && <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm font-semibold text-red-600">⚠️ {inputError}</p>}
        <button type="button" onClick={startCharge} className="w-full rounded-2xl bg-brand py-4 text-lg font-extrabold text-white shadow-lg hover:bg-brand-hover">
          🏦 계좌이체로 충전하기
        </button>
      </div>

      {/* 2단계: 입금 안내 팝업 */}
      {open && (
        <div className="fixed inset-0 z-[60] flex items-end justify-center bg-black/50 sm:items-center" onClick={(e) => e.target === e.currentTarget && close()}>
          <div
            ref={dialogRef}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-labelledby="charge-title"
            className="max-h-[92vh] w-full max-w-lg space-y-5 overflow-y-auto rounded-t-3xl bg-white p-6 outline-none sm:rounded-3xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 id="charge-title" className="text-xl font-extrabold text-ink">
                  {open.amount.toLocaleString()}원을 보내 주세요
                </h3>
                <p className="mt-0.5 text-sm text-sub">
                  입금자명 <b className="text-ink">{open.depositor}</b> · 승인되면 <b className="text-brand">{(open.amount + bonus(open.amount)).toLocaleString()}P</b> 적립
                </p>
              </div>
              <button type="button" onClick={close} className="rounded-full px-2 text-2xl leading-none text-sub hover:text-ink" aria-label="닫기">
                ×
              </button>
            </div>

            {result?.ok ? (
              <div className="space-y-4 py-4 text-center">
                <p className="text-5xl">⏳</p>
                <p className="text-lg font-extrabold text-ink">충전 승인을 요청했어요!</p>
                <p className="text-sm text-sub">{result.message}</p>
                <button type="button" onClick={close} className="w-full rounded-2xl bg-ink py-4 font-extrabold text-white">확인</button>
              </div>
            ) : (
              <>
                <div className="space-y-1">
                  <p className="text-sm font-bold text-ink">① 계좌번호를 복사하고</p>
                  <AccountCopyBox account={account} />
                </div>
                <div className="space-y-1">
                  <p className="text-sm font-bold text-ink">② 은행 앱이나 인터넷뱅킹에서 이체한 뒤</p>
                  <BankShortcuts />
                </div>
                <div className="space-y-2">
                  <p className="text-sm font-bold text-ink">③ 아래 버튼을 눌러 주세요</p>
                  {result && !result.ok && <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm font-semibold text-red-600">⚠️ {result.message}</p>}
                  <button
                    type="button"
                    onClick={confirmDeposit}
                    disabled={sending}
                    className="w-full rounded-2xl bg-green-600 py-4 text-lg font-extrabold text-white shadow-lg hover:bg-green-700 disabled:opacity-60"
                  >
                    {sending ? "요청 중..." : "✅ 입금 완료 및 충전 승인 요청"}
                  </button>
                  <p className="text-center text-xs text-sub">사장님이 입금을 확인하면 바로 적립돼요. 아직 입금 전이면 창을 닫아도 돼요.</p>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
}
