/** 서버·클라이언트 양쪽에서 쓰는 상수 (비밀 정보 없음). 카테고리는 DB(menu_categories)에서 관리합니다. */

export const SPICE_LABELS = ["안 매워요", "약간 매콤", "보통 매움", "아주 매움"] as const;

export const ORDER_STATUSES = {
  pending: "결제 대기",
  paid: "주문 접수",
  preparing: "조리·포장 중",
  delivering: "배송 중",
  delivered: "배송 완료",
  cancelled: "주문 취소",
} as const;
export type OrderStatus = keyof typeof ORDER_STATUSES;

/** 결제 수단 표시 (주문: mileage/card, 충전: transfer/card) */
export const PAYMENT_METHODS = {
  card: { label: "카드결제", cls: "bg-indigo-100 text-indigo-700" },
  mileage: { label: "마일리지", cls: "bg-orange-100 text-orange-700" },
  transfer: { label: "계좌이체", cls: "bg-teal-100 text-teal-700" },
} as const;
export type PaymentMethod = keyof typeof PAYMENT_METHODS;

/** 관리자가 문구에 넣는 자리표시자: {적립률} {10만원보너스} */
export function fillMileageTemplate(text: string, rate: number) {
  return text
    .replaceAll("{적립률}", String(rate))
    .replaceAll("{10만원보너스}", Math.floor((100000 * rate) / 100).toLocaleString());
}

/** 클라이언트로 넘기는 카테고리 형태 */
export type CategoryOption = { name: string; emoji: string };

/**
 * 할인가 계산 (손님 화면·장바구니·마일리지 결제·카드 결제 서버 검증이 모두 이 함수 하나를 씀)
 * 10원 단위 버림. 예) 10,000원 20% → 8,000원 / 6,900원 15% → 5,860원
 */
export function salePrice(price: number, discountRate: number) {
  const rate = Math.min(90, Math.max(0, Math.trunc(discountRate || 0)));
  if (rate === 0) return price;
  return Math.floor((price * (100 - rate)) / 1000) * 10;
}
