import Link from "next/link";

export const metadata = { title: "결제 실패 | 집반찬", robots: { index: false } };

const FRIENDLY: Record<string, string> = {
  PAY_PROCESS_CANCELED: "결제를 취소하셨어요.",
  USER_CANCEL: "결제를 취소하셨어요.",
  PAY_PROCESS_ABORTED: "결제가 중간에 멈췄어요. 다시 시도해 주세요.",
  REJECT_CARD_COMPANY: "카드사에서 결제를 거절했어요. 다른 카드로 시도해 주세요.",
};

/** 토스 결제창 실패·취소 → 여기로 돌아옴 (돈은 결제되지 않은 상태) */
export default async function PaymentFailPage({ searchParams }: PageProps<"/payment/fail">) {
  const sp = await searchParams;
  const code = typeof sp.code === "string" ? sp.code.slice(0, 60) : "";
  const message = typeof sp.message === "string" ? sp.message.slice(0, 200) : "";
  const isCharge = typeof sp.orderId === "string" && sp.orderId.startsWith("JBC-");

  return (
    <div className="mx-auto max-w-xl px-5 py-16">
      <div className="space-y-4 rounded-3xl bg-white p-10 text-center shadow-card">
        <p className="text-5xl">{code === "PAY_PROCESS_CANCELED" ? "🙂" : "😢"}</p>
        <p className="text-xl font-extrabold text-ink">{FRIENDLY[code] ?? "결제를 완료하지 못했어요."}</p>
        {message && !FRIENDLY[code] && <p className="text-sm text-sub">{message}</p>}
        <p className="text-sm text-sub">결제되지 않았으니 안심하세요.{code && <span className="ml-1 text-xs">({code})</span>}</p>
        <div className="flex flex-col gap-2 pt-2 sm:flex-row sm:justify-center">
          <Link href={isCharge ? "/mypage#charge" : "/checkout"} className="rounded-full bg-brand px-6 py-3 font-bold text-white">
            {isCharge ? "다시 충전하기" : "다시 결제하기"}
          </Link>
          <Link href="/" className="rounded-full border border-line px-6 py-3 font-bold text-ink">홈으로</Link>
        </div>
      </div>
    </div>
  );
}
