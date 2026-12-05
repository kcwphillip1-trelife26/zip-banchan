"use client";

/**
 * 브라우저에서 토스페이먼츠 카드 결제창 열기.
 * 공개 가능한 NEXT_PUBLIC_TOSS_CLIENT_KEY 만 사용합니다 (시크릿 키는 서버 전용).
 */
import { loadTossPayments } from "@tosspayments/tosspayments-sdk";
import type { PreparedPayment } from "@/app/(shop)/payment-actions";

type Ready = Extract<PreparedPayment, { ok: true }>;

/** 결제창을 엶. 손님이 창을 닫으면 "cancel", 그 밖의 오류는 메시지 반환. 성공 시 successUrl 로 페이지가 이동함 */
export async function openCardPayment(p: Ready): Promise<"cancel" | string | null> {
  const clientKey = process.env.NEXT_PUBLIC_TOSS_CLIENT_KEY;
  if (!clientKey) return "카드 결제 설정(NEXT_PUBLIC_TOSS_CLIENT_KEY)이 없어요. 가게에 문의해 주세요.";
  try {
    const toss = await loadTossPayments(clientKey);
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
