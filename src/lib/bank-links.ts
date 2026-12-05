/**
 * 은행 바로가기 설정.
 * - app: 모바일에서 먼저 시도하는 앱 주소(딥링크). 앱이 안 열리면 web 으로 안내합니다.
 * - web: PC 또는 앱이 없을 때 새 창으로 여는 공식 웹사이트.
 *
 * ⚠️ 은행 앱 주소는 은행이 바꿀 수 있고 공개 문서가 없는 경우가 많습니다.
 *    verified: false 인 항목은 실제 휴대폰에서 한 번 눌러보고, 안 열리면 app 값만 고치거나 null 로 두세요.
 *    (null 이면 모바일에서도 바로 웹사이트로 엽니다.)
 */
export type BankLink = {
  id: string;
  name: string;
  color: string; // 버튼 배경색
  app: string | null;
  web: string;
  verified: boolean;
};

export const BANK_LINKS: BankLink[] = [
  { id: "toss", name: "토스", color: "#0064FF", app: "supertoss://", web: "https://toss.im", verified: true },
  { id: "kakao", name: "카카오뱅크", color: "#FEE500", app: "kakaobank://", web: "https://www.kakaobank.com", verified: true },
  { id: "kb", name: "KB국민", color: "#FFBC00", app: "kbbank://", web: "https://www.kbstar.com", verified: false },
  { id: "shinhan", name: "신한 SOL", color: "#0046FF", app: "shinhan-sr-ansimclick://", web: "https://www.shinhan.com", verified: false },
  { id: "nh", name: "NH농협", color: "#00A651", app: "nhallonebank://", web: "https://banking.nonghyup.com", verified: false },
  { id: "woori", name: "우리", color: "#0067AC", app: null, web: "https://www.wooribank.com", verified: true },
  { id: "hana", name: "하나", color: "#008485", app: null, web: "https://www.kebhana.com", verified: true },
];

export const isMobileUA = (ua: string) => /Android|iPhone|iPad|iPod/i.test(ua);
