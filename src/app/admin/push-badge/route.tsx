import { ImageResponse } from "next/og";

/**
 * 안드로이드 상단 상태바·잠금화면에 뜨는 작은 알림 배지 (/admin/push-badge, 96×96)
 * 안드로이드는 배지를 "투명 배경 + 흰색 모양"으로만 그리므로, 색 있는 앱 아이콘을 쓰면 흰 네모로 보임
 * → 투명 배경에 흰 종 모양만 그림. 로그인 없이 받아가야 해서 proxy.ts 인증 예외.
 */
export const dynamic = "force-static";

export function GET() {
  return new ImageResponse(
    (
      <svg width="96" height="96" viewBox="0 0 96 96" xmlns="http://www.w3.org/2000/svg">
        <circle cx="48" cy="14" r="6" fill="#ffffff" />
        <path d="M48 18 c-16 0 -26 12 -26 29 v12 c0 6 -5 10 -10 14 h72 c-5 -4 -10 -8 -10 -14 v-12 c0 -17 -10 -29 -26 -29 z" fill="#ffffff" />
        <path d="M38 77 a10 9 0 0 0 20 0 z" fill="#ffffff" />
      </svg>
    ),
    { width: 96, height: 96 },
  );
}
