/**
 * 집반찬 앱 아이콘 그림 (ImageResponse 용) — 따뜻한 주황 배경 + 김 나는 밥그릇 + 젓가락
 * 글꼴 없이 도형(SVG)만 사용 → 한글 폰트·외부 이모지 다운로드 없이 어디서나 같은 모양.
 * 주요 그림은 가운데 80% 안에 있어 안드로이드 "maskable"(원형·둥근 사각 잘림) 아이콘으로도 안전.
 */
export function AppIconArt({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 512 512" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fb923c" />
          <stop offset="1" stopColor="#ea580c" />
        </linearGradient>
      </defs>
      <rect width="512" height="512" fill="url(#bg)" />
      {/* 김 */}
      <g fill="none" stroke="#ffffff" strokeOpacity="0.85" strokeWidth="14" strokeLinecap="round">
        <path d="M206 158 q-18 -20 0 -40 q18 -20 0 -40" />
        <path d="M256 150 q-18 -20 0 -40 q18 -20 0 -40" />
        <path d="M306 158 q-18 -20 0 -40 q18 -20 0 -40" />
      </g>
      {/* 젓가락 */}
      <g stroke="#7c2d12" strokeWidth="12" strokeLinecap="round">
        <line x1="300" y1="248" x2="392" y2="146" />
        <line x1="322" y1="256" x2="410" y2="160" />
      </g>
      {/* 밥 */}
      <path d="M140 262 a116 92 0 0 1 232 0 z" fill="#fffaf2" />
      <circle cx="226" cy="222" r="11" fill="#22c55e" />
      <circle cx="276" cy="210" r="9" fill="#ef4444" />
      <circle cx="304" cy="232" r="8" fill="#facc15" />
      {/* 그릇 */}
      <path d="M118 262 h276 a138 130 0 0 1 -276 0 z" fill="#ffffff" />
      <path d="M152 312 Q256 334 360 312" fill="none" stroke="#fdba74" strokeWidth="12" strokeLinecap="round" />
      <rect x="206" y="386" width="100" height="22" rx="11" fill="#ffffff" />
    </svg>
  );
}

/**
 * 집반찬 관리자 앱 아이콘 — 다크 네이비 배경 + 주황 밥그릇 + 주황 알림 종 배지
 * 손님용(주황 배경)과 홈 화면에서 한눈에 구분되도록 색을 반대로 씀. 그림은 가운데 80% 안 (maskable 안전)
 */
export function AdminIconArt({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 512 512" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="nv" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#1f2937" />
          <stop offset="1" stopColor="#0b1220" />
        </linearGradient>
      </defs>
      <rect width="512" height="512" fill="url(#nv)" />
      {/* 김 */}
      <g fill="none" stroke="#fb923c" strokeOpacity="0.9" strokeWidth="13" strokeLinecap="round">
        <path d="M196 196 q-16 -18 0 -36 q16 -18 0 -36" />
        <path d="M246 188 q-16 -18 0 -36 q16 -18 0 -36" />
      </g>
      {/* 밥 + 그릇 */}
      <path d="M128 286 a108 84 0 0 1 216 0 z" fill="#fff7ed" />
      <path d="M108 286 h256 a128 118 0 0 1 -256 0 z" fill="#ea580c" />
      <path d="M140 332 Q236 352 332 332" fill="none" stroke="#fdba74" strokeWidth="11" strokeLinecap="round" />
      <rect x="190" y="398" width="92" height="20" rx="10" fill="#ea580c" />
      {/* 알림 종 배지 */}
      <circle cx="356" cy="170" r="66" fill="#f97316" stroke="#111827" strokeWidth="10" />
      <circle cx="356" cy="124" r="8" fill="#ffffff" />
      <path d="M356 130 c-22 0 -36 17 -36 40 v18 c0 9 -7 15 -15 21 h102 c-8 -6 -15 -12 -15 -21 v-18 c0 -23 -14 -40 -36 -40 z" fill="#ffffff" />
      <path d="M342 216 a14 12 0 0 0 28 0 z" fill="#ffffff" />
    </svg>
  );
}
