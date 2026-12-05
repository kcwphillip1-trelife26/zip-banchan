import { requireUser } from "@/lib/user-auth";
import ConfirmPayment from "./ConfirmPayment";

export const metadata = { title: "결제 확인 | 집반찬", robots: { index: false } };

/** 토스 결제창 성공 → 여기로 돌아옴. 실제 승인은 ConfirmPayment 가 /api/payments/confirm 으로 요청 */
export default async function PaymentSuccessPage({ searchParams }: PageProps<"/payment/success">) {
  const sp = await searchParams;
  const one = (v: string | string[] | undefined) => (typeof v === "string" ? v : "");
  const q = { paymentKey: one(sp.paymentKey), orderId: one(sp.orderId), amount: one(sp.amount) };
  await requireUser(`/payment/success?${new URLSearchParams(q).toString()}`);

  return (
    <div className="mx-auto max-w-xl px-5 py-16">
      <ConfirmPayment {...q} />
    </div>
  );
}
