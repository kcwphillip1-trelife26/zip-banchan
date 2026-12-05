import "server-only";

/**
 * 토스페이먼츠 서버 API (결제 승인·취소).
 * TOSS_SECRET_KEY 는 이 파일(server-only)에서만 읽으며 브라우저로 절대 보내지 않습니다.
 * 문서: https://docs.tosspayments.com/reference#결제-승인
 */
import { createHmac } from "node:crypto";
import { serverEnv } from "./server-env";

const API = "https://api.tosspayments.com/v1/payments";

function authHeader() {
  // Basic 인증: base64("시크릿키:")  (비밀번호 자리는 비워 두고 콜론을 붙임)
  return `Basic ${Buffer.from(`${serverEnv.tossSecretKey()}:`).toString("base64")}`;
}

/** 승인 응답 중 우리가 쓰는 값 */
export type TossPayment = {
  paymentKey: string;
  orderId: string;
  status: string; // DONE 이어야 결제 완료
  totalAmount: number;
  method: string | null; // "카드", "간편결제" ...
  approvedAt: string | null;
  receipt?: { url?: string } | null;
};

export type TossResult = { ok: true; payment: TossPayment } | { ok: false; code: string; message: string; network?: boolean };

async function call(path: string, body: unknown, idempotencyKey: string): Promise<TossResult> {
  try {
    const res = await fetch(`${API}${path}`, {
      method: "POST",
      headers: {
        Authorization: authHeader(),
        "Content-Type": "application/json",
        // 같은 요청을 다시 보내도(새로고침·네트워크 재시도) 한 번만 처리되게 함
        "Idempotency-Key": idempotencyKey,
      },
      body: JSON.stringify(body),
      cache: "no-store",
      signal: AbortSignal.timeout(30_000),
    });
    const data = (await res.json().catch(() => ({}))) as Partial<TossPayment> & { code?: string; message?: string };
    if (!res.ok) return { ok: false, code: data.code ?? `HTTP_${res.status}`, message: data.message ?? "결제 승인에 실패했어요." };
    return { ok: true, payment: data as TossPayment };
  } catch {
    return { ok: false, code: "NETWORK_ERROR", message: "결제사와 통신하지 못했어요. 잠시 후 다시 시도해 주세요.", network: true };
  }
}

/** 결제 승인 — 이 호출이 성공해야 실제로 돈이 결제됩니다 */
export function confirmTossPayment(p: { paymentKey: string; orderId: string; amount: number }) {
  return call("/confirm", p, `confirm-${p.orderId}`);
}

/** 결제 전액 취소 (승인 후 주문 저장이 실패했을 때 손님 돈을 돌려줌) */
export function cancelTossPayment(paymentKey: string, reason: string) {
  return call(`/${encodeURIComponent(paymentKey)}/cancel`, { cancelReason: reason }, `cancel-${paymentKey}`);
}

/**
 * 토스 customerKey: 회원마다 고정이지만 추측할 수 없는 값.
 * (토스 권장: 이메일·전화번호·순번처럼 유추 가능한 값 금지)
 */
export function tossCustomerKey(userId: number) {
  const h = createHmac("sha256", serverEnv.userSessionSecret()).update(`toss-customer:${userId}`).digest("base64url");
  return `jb_${h.slice(0, 32)}`;
}
