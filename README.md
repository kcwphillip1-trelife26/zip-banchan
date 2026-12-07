# 집반찬 새벽배송 쇼핑몰 (Next.js)

Next.js 16 (App Router, TypeScript, Tailwind v4) + Neon PostgreSQL (pgvector)

## 실행
```bash
npm install
npm run db:init                   # db/schema.sql 적용 (여러 번 실행해도 안전)
npm run db:seed-demo              # (선택) 관리자 화면 확인용 데모 회원·주문·충전신청
npm run db:seed-demo -- --clean   # 데모 데이터 삭제
npm run db:seed-menus             # (선택) 샘플 반찬 19개 + AI 추천용 임베딩
npm run db:seed-menus -- --clean  # 샘플 반찬 삭제 (사진 없는 샘플만)
npm run db:backfill-dong          # (한 번) 예전 회원·주문 주소에 법정동 채우기 (카카오 주소검색, 분석 탭 지역 집계용)
npm run dev                       # http://localhost:3000
```

## 구조
| 경로 | 설명 |
|---|---|
| `/` | 손님 메인: 마감 카운트다운, 카테고리 필터, 반찬 카드, 마일리지 혜택, 배송지역 확인 (`src/app/(shop)`) |
| PWA (앱 설치) | `src/app/manifest.webmanifest/route.ts`(id `zip-banchan-customer-v1`, start_url `/?app=customer`, 손님 화면 `(shop)/layout.tsx` 에서만 연결 — 전역 `app/manifest.ts` 는 /admin 에도 링크가 붙어 쓰지 않음), `icon.tsx`(/icon/192·512, maskable 겸용), `apple-icon.tsx`(180), `public/sw.js`(아무 것도 캐시하지 않는 최소 서비스 워커 + 오프라인 안내). 모바일에서만 하단 '📲 앱 설치' 바: 안드로이드는 beforeinstallprompt → [바로 설치], 아이폰은 [설치 방법 보기] 안내 (`InstallAppBar.tsx`, 닫으면 세션 동안 숨김) |
| `/menus/[id]` | 반찬 상세: 사진·가격·맵기·보관일수·주재료·알레르기·보관/조리 팁·수량·장바구니/바로 주문, 하단 후기(별점·작성·본인 삭제) |
| `/admin/reviews` | (관리자) 후기 검색·별점 필터·삭제 |
| `/admin/analytics`, `/api/admin/analytics?period=all\|30d\|7d` | (관리자) 고객·주문 분석: KPI, 동·단지별 TOP 10, 인기 반찬·카테고리, 시간대·요일 히트맵, 배송·결제 비율, 단골 TOP 5, 자동 인사이트 (`src/lib/analytics.ts`, 결제 완료 주문만·KST) |
| `/admin/analytics/map`, `/api/admin/order-map?period=daily\|weekly\|monthly\|all&delivery=all\|dawn` | (관리자) 네이버 부동산 스타일 주문 지도: 아파트 단지(주소 괄호 단지명 → 없으면 상세주소에서 추출, 동·호수 제외, 띄어쓰기·쉼표 무시)별 주문·새벽/지정/즉시·매출·주요 반찬. 줌 13 이하는 구·동 합계, 14 이상은 단지별 숫자 원형 마커(새벽 위주=그린, 지정·즉시 위주=오렌지), 클릭 시 우측 상세 패널. 좌표는 카카오 주소검색 → 실패 시 키워드검색(구+단지명) → 메모리·`geocode_cache` 캐시, 그래도 실패 시 방학역 근처. 지도가 막혀도 보이는 순위표·새벽배송 집계표. **네이버 클라우드 콘솔에 Web 서비스 URL(localhost·배포 도메인) 등록 필요** |
| `reviews` 테이블 | 회원 1명당 반찬 1개에 후기 1개(UNIQUE). AI 추천은 평점(베이지안 평균)·후기 키워드를 가산점으로 반영 (`src/lib/recommend.ts`) |
| 할인·배지 | `menus.discount_rate`(0~90%) · `is_new` · `is_best` · `is_top_seller`. 할인가는 `salePrice()`(`src/lib/menu-constants.ts`, 10원 단위 버림) 하나로 카드·장바구니·마일리지 결제·카드 승인 검증·AI 추천이 모두 계산. '최다 판매'는 결제 완료 주문의 누적 수량 상위 N개(`site_settings.top_seller_count`, 0=끔)에 자동 표시 + 관리자 수동 ON |
| 오늘의 할인 | 메인 빨간 배너(문구는 관리자 디자인 탭) + '🔥 오늘의 할인' 탭. 배너를 누르면 할인 반찬 전체 목록(사진·정가 취소선·할인율·할인가)이 열리고 바로 담기 (`DealPicker.tsx`) |
| `/signup`, `/login` | 회원가입(우편번호 검색·공동현관 암호화·비상연락망) / 로그인 |
| 배송 방식 | 🌙 새벽배송(06~09시, 무료) / ⏰ 지정시간(+`scheduled_delivery_fee`, 2시간 이후~7일 이내 09~21시) / ⚡ 즉시배송(+`express_delivery_fee`, 09~20시 접수). 규칙은 `src/lib/delivery.ts`, 금액은 `quoteOrder()`(`src/lib/order-core.ts`) 하나로 마일리지·카드 결제 모두 계산 |
| `/cart`, `/checkout` | 장바구니(브라우저 저장) / 마일리지 차감 결제 (가격·잔액은 서버가 DB로 재계산) |
| `/mypage` | 마일리지 잔액·충전(계좌이체 전용 → 관리자 승인)·주문 내역. 카드 결제는 장바구니 주문에서만 |
| `/payment/success`, `/payment/fail` | 토스페이먼츠 결제창에서 돌아오는 화면. success 는 `/api/payments/confirm` 으로 승인 요청 |
| `/api/payments/confirm` | (로그인 회원) 금액·소유자 검증 → 토스 승인 API(`TOSS_SECRET_KEY`) → 승인 확인 후에만 주문 저장/마일리지 적립. 저장 실패 시 자동 결제 취소 (`src/lib/payments.ts`) |
| `/api/ai/recommend` | (공개) AI 반찬 골라담기 — LLM 조건 추출 → SQL 하드 필터 → pgvector 유사도 → 조합 → 서버 예산 검증. IP당 1분 6회 |
| `src/lib/bank-links.ts` | 마일리지 충전 팝업의 은행 앱(딥링크)·웹 바로가기 목록. `verified: false` 항목은 실제 휴대폰에서 확인 필요 |
| `menu_categories` 테이블 | 반찬 카테고리 (관리자 메뉴 탭에서 추가·이름변경·순서·삭제). 이름 변경 시 메뉴도 자동 반영(FK ON UPDATE CASCADE) |
| `/api/weather` | 기상청 단기예보로 배송일 새벽 06~09시 한파·비·눈 안내 (오류 시 `{ok:false, alerts:[]}`) |
| 관리자 앱(PWA) | `/admin/manifest.webmanifest`(`src/app/admin/manifest.webmanifest/route.ts`, id·scope `/admin` → 손님용 앱과 별도 설치), `src/app/admin/icon.tsx`·`apple-icon.tsx`(다크 네이비 + 주황), `src/app/admin/layout.tsx`(관리자 매니페스트·테마색 #111827). 매니페스트·아이콘은 `src/proxy.ts` 에서 로그인 검사 제외. 관리자 헤더(휴대폰·PC)에 [📲 관리자 전용 앱 다운로드(홈 화면 설치)]·[🔔 휴대폰 주문 알림 권한 켜기]·[🧪 테스트 알림 보내기] (`AdminAppButtons.tsx`) |
| 새 주문 알림 | 관리자 화면이 7초마다 `/api/admin/orders/latest?after=<id>` 확인 → 오른쪽 위 알림창(지역·배송유형·금액·메뉴) + Web Audio '띵동' (`AdminOrderAlerts.tsx`, 소리는 화면을 한 번 누른 뒤부터). 휴대폰 푸시: `/api/admin/push-subscribe`(구독 저장·확인 알림·해제) → `admin_push_subscriptions` 테이블(없으면 자동 생성), 마일리지 주문 완료·카드 승인 직후 `scheduleNewOrderPush()`(`src/lib/push.ts`, `after()` 로 응답 뒤 발송, 실패·키 없음에도 주문은 그대로). 전달 옵션 `TTL: 60`·`urgency: high`(잠금·절전 상태에서도 즉시). 만료 구독(404/410) 자동 삭제, 서버 키가 바뀐 구독은 관리자 화면을 열 때 자동 재발급. [🧪 테스트 알림 보내기] = `PATCH /api/admin/push-subscribe`. `public/sw.js`(범위 `/`)가 push → 주문마다 새 알림(tag `order-<시각>`, 아이콘 `/admin/icon`(→ /admin/icon/192 rewrite), requireInteraction·renotify·진동, 배지 `/admin/push-badge`), 클릭 → /admin/orders. 아이폰은 홈 화면에 설치한 관리자 앱에서만 알림 가능 |
| `/admin/login` | 관리자 로그인 (.env 의 ADMIN_ID / ADMIN_PASSWORD) |
| `/admin` | 관리자 CMS 6개 탭: `/admin/design`, `/admin/menus`, `/admin/orders`, `/admin/members`, `/admin/reviews`, `/admin/analytics` — 미로그인 시 `src/proxy.ts` 가 /admin/login 으로 이동 |
| `/api/ai/analyze` | (관리자) 반찬 사진 → OpenAI Vision 분석 |
| `/api/admin/upload` | (관리자) 로고·메뉴 사진 업로드 → Neon `uploaded_images` 저장 |
| `/api/images/[id]` | 업로드 사진 공개 조회 |
| `db/schema.sql` | site_settings, menus(embedding VECTOR(1536)), users, orders, mileage_requests |
| `legacy/` | 기존 정적 사이트 (참고용) |

## 보안 규칙
- 비밀 키는 `src/lib/server-env.ts`(`server-only`)를 통해서만 읽습니다. 클라이언트 컴포넌트에서 import 하면 빌드가 실패합니다.
- 브라우저에 노출 가능한 값은 `NEXT_PUBLIC_` 접두사만 사용합니다.
- 관리자 세션: HS256 서명 JWT, `HttpOnly; SameSite=Strict; Secure(운영)` 쿠키, 8시간 만료.
- 관리자용 Server Action 을 추가할 때는 맨 앞에서 `await requireAdmin()` 을 호출하세요.
- 공동현관 비밀번호는 `encryptField()`(AES-256-GCM, `src/lib/crypto.ts`)로 암호화해 `*_enc` 컬럼에 저장하고, 관리자 화면에서만 `decryptField()` 로 복호화합니다.
- **`FIELD_ENCRYPTION_KEY` 를 잃어버리면 저장된 공동현관 비밀번호를 복구할 수 없습니다.** 안전한 곳에 따로 백업하세요.
- 손님 세션은 관리자와 별도 비밀키(`USER_SESSION_SECRET`)·쿠키(`jb_user_session`)를 씁니다. 회원 비밀번호는 bcrypt 해시.
- 주문 결제는 "잔액 차감 + 주문 생성"을 SQL 한 문장으로 처리해, 잔액이 모자라면 아무것도 바뀌지 않습니다.
- 손님 화면에서는 공동현관 비밀번호를 복호화하지 않습니다(등록 여부만 표시).
- 카드 결제 금액은 결제창을 열기 전에 서버가 DB 가격으로 계산해 `payments` 테이블에 고정합니다. 결제창에서 돌아온 `amount` 가 이 값과 다르면 승인 API 를 호출하지 않습니다.
- `TOSS_SECRET_KEY` 는 `src/lib/toss.ts`(server-only)에서만 사용합니다. 브라우저는 `NEXT_PUBLIC_TOSS_CLIENT_KEY` 만 씁니다.
- 운영 전환: 토스페이먼츠 개발자센터의 **API 개별 연동 키**(live_ck_ / live_sk_)로 .env 를 바꾸면 됩니다.
- 휴대폰 알림 키: `NEXT_PUBLIC_VAPID_PUBLIC_KEY`(브라우저 공개 가능) / `VAPID_PRIVATE_KEY`(서버 `src/lib/push.ts` 전용). 선택 `VAPID_SUBJECT`(없으면 가게 대표 메일 → 사이트 주소). 키를 바꾸면 관리자 기기마다 알림을 다시 켜야 합니다. 푸시 내용에는 이름·전화번호·동호수를 넣지 않습니다.
- 메뉴 저장 시 `text-embedding-3-small` 로 1536차원 벡터를 만들어 `menus.embedding` 에 저장합니다 (AI 추천용).
