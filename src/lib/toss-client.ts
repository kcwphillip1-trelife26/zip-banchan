"use client";

/**
 * 브라우저에서 토스페이먼츠 카드 결제창 열기.
 * 공개 가능한 NEXT_PUBLIC_TOSS_CLIENT_KEY 만 사용합니다 (시크릿 키는 서버 전용).
 */
import { loadTossPayments } from "@tosspayments/tosspayments-sdk";
import type { PreparedPayment } from "@/app/(shop)/payment-actions";

type Ready = Extract<PreparedPayment, { ok: true }>;

/** 결제창을 엶. 손님이 창을 닫으면 "cancel", 그 밖의 오류는 메시지 반환. 성공 시 successUrl 로 페이지가 이동함 */
/** 토스 SDK 스크립트가 광고 차단기·느린 네트워크로 끝없이 안 열리면 버튼이 멈추지 않도록 시간 제한 */
const LOAD_TIMEOUT_MS = 15_000;

function withTimeout<T>(p: Promise<T>, ms: number, message: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const t = setTimeout(() => reject(new Error(message)), ms);
    p.then(
      (v) => (clearTimeout(t), resolve(v)),
      (e) => (clearTimeout(t), reject(e)),
    );
  });
}

export async function openCardPayment(p: Ready): Promise<"cancel" | string | null> {
  // NEXT_PUBLIC_ 값은 빌드할 때 코드에 박힘 → Vercel 환경변수에 넣은 뒤에는 다시 배포해야 반영됨
  const clientKey = process.env.NEXT_PUBLIC_TOSS_CLIENT_KEY?.trim();
  if (!clientKey) return "카드 결제 설정(NEXT_PUBLIC_TOSS_CLIENT_KEY)이 없어요. 가게에 문의해 주세요.";
  if (!/^(test|live)_(ck|gck)_/.test(clientKey)) return "카드 결제 키 형식이 올바르지 않아요(클라이언트 키 필요). 가게에 문의해 주세요.";
  try {
    const toss = await withTimeout(
      loadTossPayments(clientKey),
      LOAD_TIMEOUT_MS,
      "카드 결제창을 불러오지 못했어요. 광고 차단 기능을 끄거나 네트워크를 확인한 뒤 다시 시도해 주세요.",
    );
    const payment = toss.payment({ customerKey: p.customerKey });
    await payment.requestPayment({
      method: "CARD",
      amount: { currency: "KRW", value: p.amount },
      orderId: p.orderId,
      orderName: p.orderName,
      customerName: p.customerName,
      customerMobilePhone: p.customerMobilePhone || null,
      successUrl: `${window.location.origin}/payment/success`,
      failUrl: `${window.location.origin}/payment/fail`,
      card: { useEscrow: false, flowMode: "DEFAULT", useCardPoint: false, useAppCardOnly: false },
    });
    return null;
  } catch (e) {
    const code = (e as { code?: string }).code;
    if (code === "USER_CANCEL" || code === "PAY_PROCESS_CANCELED") return "cancel";
    return (e as { message?: string }).message || "결제창을 열지 못했어요. 잠시 후 다시 시도해 주세요.";
  }
}
