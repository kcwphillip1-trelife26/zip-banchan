-- =============================================================
-- 집반찬 새벽배송 쇼핑몰 스키마 (Neon PostgreSQL + pgvector)
-- 여러 번 실행해도 안전하도록 IF NOT EXISTS / ON CONFLICT 사용
-- 실행: npm run db:init
-- =============================================================

CREATE EXTENSION IF NOT EXISTS vector;

-- -------------------------------------------------------------
-- 1. 사이트 설정 (단일 행: id = 1)
-- -------------------------------------------------------------
CREATE TABLE IF NOT EXISTS site_settings (
  id                  SMALLINT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  logo_image_url      TEXT,
  store_name          VARCHAR(100)  NOT NULL DEFAULT '집반찬',
  hero_title          TEXT          NOT NULL DEFAULT '',
  hero_subtitle       TEXT          NOT NULL DEFAULT '',
  top_banner_notice   TEXT          NOT NULL DEFAULT '',
  order_cutoff_time   TIME          NOT NULL DEFAULT '23:00',
  mileage_bonus_rate  NUMERIC(5,2)  NOT NULL DEFAULT 5.00
                      CHECK (mileage_bonus_rate >= 0 AND mileage_bonus_rate <= 100),
  footer_phone        VARCHAR(30),
  footer_email        VARCHAR(255),
  footer_address      TEXT,
  owner_name          VARCHAR(50)   NOT NULL DEFAULT '김찬우',  -- 대표자명
  updated_at          TIMESTAMPTZ   NOT NULL DEFAULT now()
);

INSERT INTO site_settings (
  id, logo_image_url, store_name, hero_title, hero_subtitle, top_banner_notice,
  order_cutoff_time, mileage_bonus_rate, footer_phone, footer_email, footer_address
) VALUES (
  1,
  NULL,
  '집반찬',
  '바쁜 일상, 따뜻하게 올려지는 우리 가족 아침 반찬',
  '밤 11시까지 주문하면 다음 날 새벽 6~9시, 집 앞 보온 박스로 배송해 드려요.',
  '🚚 신규 회원가입 시 마일리지 추가 적립 혜택!',
  '23:00',
  5.00,
  '1588-0000',
  'help@jipbanchan.kr',
  '서울특별시 OO구 OO로 00, 1층 집반찬 조리센터'
) ON CONFLICT (id) DO NOTHING;

-- -------------------------------------------------------------
-- 2. 메뉴 (AI 추천용 embedding 포함)
-- -------------------------------------------------------------
CREATE TABLE IF NOT EXISTS menus (
  id               BIGSERIAL PRIMARY KEY,
  name             VARCHAR(100) NOT NULL,
  category         VARCHAR(30)  NOT NULL,   -- menu_categories(name) 참조 (아래 v4 마이그레이션에서 FK 추가)
  price            INTEGER      NOT NULL CHECK (price >= 0),
  ingredients      TEXT         NOT NULL DEFAULT '',
  allergens        TEXT[]       NOT NULL DEFAULT '{}',
  tags             TEXT[]       NOT NULL DEFAULT '{}',    -- 추천 태그 (예: 아이반찬, 저염)
  spice_level      SMALLINT     NOT NULL DEFAULT 0 CHECK (spice_level BETWEEN 0 AND 3), -- 0 안매움 ~ 3 매우매움
  shelf_life_days  SMALLINT     NOT NULL DEFAULT 3 CHECK (shelf_life_days > 0),
  description      TEXT         NOT NULL DEFAULT '',
  image_url        TEXT,
  is_sold_out      BOOLEAN      NOT NULL DEFAULT FALSE,
  embedding        VECTOR(1536),                          -- OpenAI text-embedding-3-small 차원
  created_at       TIMESTAMPTZ  NOT NULL DEFAULT now(),
  updated_at       TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS menus_category_idx ON menus (category);
CREATE INDEX IF NOT EXISTS menus_embedding_idx ON menus USING hnsw (embedding vector_cosine_ops);

-- -------------------------------------------------------------
-- 3. 회원
-- -------------------------------------------------------------
CREATE TABLE IF NOT EXISTS users (
  id                       BIGSERIAL PRIMARY KEY,
  login_id                 VARCHAR(50)  NOT NULL UNIQUE,
  password_hash            TEXT         NOT NULL,          -- bcrypt 해시 (평문 저장 금지)
  name                     VARCHAR(50)  NOT NULL,
  phone                    VARCHAR(20)  NOT NULL,
  email                    VARCHAR(255),
  postcode                 VARCHAR(10)  NOT NULL,          -- 우편번호 검색 결과
  address                  TEXT         NOT NULL,          -- 도로명/지번 주소
  address_detail           TEXT         NOT NULL DEFAULT '',-- 상세주소 (동·호수)
  entrance_password_enc    TEXT,                           -- 공동현관 비밀번호 (AES-256-GCM 암호문, 평문 저장 금지)
  emergency_contact_name   VARCHAR(50),                    -- 비상연락망
  emergency_contact_phone  VARCHAR(20),
  delivery_note            TEXT,                           -- 배송 요청사항
  mileage_balance          INTEGER      NOT NULL DEFAULT 0 CHECK (mileage_balance >= 0),
  created_at               TIMESTAMPTZ  NOT NULL DEFAULT now(),
  updated_at               TIMESTAMPTZ  NOT NULL DEFAULT now()
);

-- -------------------------------------------------------------
-- 4. 주문 (새벽배송 06:00 ~ 09:00)
-- -------------------------------------------------------------
CREATE TABLE IF NOT EXISTS orders (
  id                      BIGSERIAL PRIMARY KEY,
  order_no                VARCHAR(30)  NOT NULL UNIQUE,
  user_id                 BIGINT       NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  items                   JSONB        NOT NULL,           -- [{menu_id, name, price, qty}] 주문 시점 스냅샷
  total_amount            INTEGER      NOT NULL CHECK (total_amount >= 0),
  used_mileage            INTEGER      NOT NULL DEFAULT 0 CHECK (used_mileage >= 0),
  delivery_date           DATE         NOT NULL,
  delivery_window_start   TIME         NOT NULL DEFAULT '06:00',
  delivery_window_end     TIME         NOT NULL DEFAULT '09:00',
  recipient_name          VARCHAR(50)  NOT NULL,           -- 배송지 스냅샷 (회원정보 변경과 무관하게 보존)
  recipient_phone         VARCHAR(20)  NOT NULL,
  postcode                VARCHAR(10)  NOT NULL,
  address                 TEXT         NOT NULL,
  address_detail          TEXT         NOT NULL DEFAULT '',
  entrance_password_enc   TEXT,                            -- AES-256-GCM 암호문
  delivery_note           TEXT,
  status                  VARCHAR(20)  NOT NULL DEFAULT 'pending'
                          CHECK (status IN ('pending','paid','preparing','delivering','delivered','cancelled')),
  created_at              TIMESTAMPTZ  NOT NULL DEFAULT now(),
  updated_at              TIMESTAMPTZ  NOT NULL DEFAULT now(),
  CONSTRAINT orders_dawn_window CHECK (
    delivery_window_start >= '06:00' AND delivery_window_end <= '09:00'
    AND delivery_window_start < delivery_window_end
  )
);

CREATE INDEX IF NOT EXISTS orders_user_idx ON orders (user_id);
CREATE INDEX IF NOT EXISTS orders_delivery_date_idx ON orders (delivery_date);

-- -------------------------------------------------------------
-- 5. 마일리지 충전 요청 (관리자 승인)
-- -------------------------------------------------------------
CREATE TABLE IF NOT EXISTS mileage_requests (
  id              BIGSERIAL PRIMARY KEY,
  user_id         BIGINT       NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  amount          INTEGER      NOT NULL CHECK (amount > 0),        -- 입금(충전) 금액
  bonus_rate      NUMERIC(5,2) NOT NULL DEFAULT 0,                 -- 요청 시점 추가 적립률 스냅샷
  bonus_amount    INTEGER      NOT NULL DEFAULT 0 CHECK (bonus_amount >= 0),
  depositor_name  VARCHAR(50),                                     -- 입금자명
  status          VARCHAR(20)  NOT NULL DEFAULT 'pending'
                  CHECK (status IN ('pending','approved','rejected')),
  admin_memo      TEXT,
  requested_at    TIMESTAMPTZ  NOT NULL DEFAULT now(),
  processed_at    TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS mileage_requests_status_idx ON mileage_requests (status);
CREATE INDEX IF NOT EXISTS mileage_requests_user_idx ON mileage_requests (user_id);

-- -------------------------------------------------------------
-- 6. 업로드 이미지 (로고·메뉴 사진) — /api/images/{id} 로 제공
-- -------------------------------------------------------------
CREATE TABLE IF NOT EXISTS uploaded_images (
  id          UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
  mime_type   VARCHAR(30)  NOT NULL CHECK (mime_type IN ('image/jpeg','image/png','image/webp')),
  byte_size   INTEGER      NOT NULL,
  data        BYTEA        NOT NULL,
  created_at  TIMESTAMPTZ  NOT NULL DEFAULT now()
);

-- -------------------------------------------------------------
-- 마이그레이션 (이미 만들어진 DB 를 최신 구조로 맞춤)
-- -------------------------------------------------------------
ALTER TABLE site_settings ADD COLUMN IF NOT EXISTS owner_name VARCHAR(50) NOT NULL DEFAULT '김찬우';
ALTER TABLE menus         ADD COLUMN IF NOT EXISTS tags TEXT[] NOT NULL DEFAULT '{}';

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns
             WHERE table_name = 'users' AND column_name = 'entrance_password') THEN
    ALTER TABLE users RENAME COLUMN entrance_password TO entrance_password_enc;
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.columns
             WHERE table_name = 'orders' AND column_name = 'entrance_password') THEN
    ALTER TABLE orders RENAME COLUMN entrance_password TO entrance_password_enc;
  END IF;
END $$;

COMMENT ON COLUMN users.entrance_password_enc  IS 'AES-256-GCM 암호문 (v1:iv:tag:data, base64). 키: FIELD_ENCRYPTION_KEY';
COMMENT ON COLUMN orders.entrance_password_enc IS 'AES-256-GCM 암호문 (v1:iv:tag:data, base64). 키: FIELD_ENCRYPTION_KEY';

-- -------------------------------------------------------------
-- v3: 손님 화면 (문 앞 위치, 입금 계좌)
-- -------------------------------------------------------------
ALTER TABLE users         ADD COLUMN IF NOT EXISTS door_location VARCHAR(50);   -- 문 앞 / 경비실 / 택배함 ...
ALTER TABLE orders        ADD COLUMN IF NOT EXISTS door_location VARCHAR(50);
ALTER TABLE site_settings ADD COLUMN IF NOT EXISTS bank_account TEXT NOT NULL
                          DEFAULT '농협 000-0000-0000-00 (예금주: 김찬우)';     -- 마일리지 충전 입금 계좌
ALTER TABLE orders ADD COLUMN IF NOT EXISTS emergency_contact_name  VARCHAR(50);   -- 주문 시점 비상연락망 스냅샷
ALTER TABLE orders ADD COLUMN IF NOT EXISTS emergency_contact_phone VARCHAR(20);

-- =============================================================
-- v4: 카테고리 관리 · 입금계좌 분리 · 홈페이지 전체 노코드 편집
-- =============================================================

-- 1) 반찬 카테고리 (관리자가 추가·수정·삭제·순서변경)
CREATE TABLE IF NOT EXISTS menu_categories (
  id          SERIAL       PRIMARY KEY,
  name        VARCHAR(30)  NOT NULL UNIQUE,
  emoji       VARCHAR(16)  NOT NULL DEFAULT '🍱',
  sort_order  INTEGER      NOT NULL DEFAULT 0,
  created_at  TIMESTAMPTZ  NOT NULL DEFAULT now()
);
INSERT INTO menu_categories (name, emoji, sort_order) VALUES
  ('국·찌개', '🍲', 10), ('마른반찬', '🥜', 20), ('도시락', '🍱', 30), ('메인요리', '🍖', 40),
  ('아이반찬', '🧒', 50), ('주간 세트', '📦', 60), ('밑반찬', '🥬', 70), ('오늘의 갓 만든 반찬', '🍳', 80)
ON CONFLICT (name) DO NOTHING;
INSERT INTO menu_categories (name, sort_order) SELECT DISTINCT category, 999 FROM menus ON CONFLICT (name) DO NOTHING;

ALTER TABLE menus DROP CONSTRAINT IF EXISTS menus_category_check;   -- 고정 목록 제거
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'menus_category_fkey') THEN
    -- 카테고리 이름을 바꾸면 메뉴도 자동으로 따라감, 메뉴가 남아있는 카테고리는 삭제 불가
    ALTER TABLE menus ADD CONSTRAINT menus_category_fkey
      FOREIGN KEY (category) REFERENCES menu_categories(name) ON UPDATE CASCADE ON DELETE RESTRICT;
  END IF;
END $$;

-- 2) 입금 계좌: 은행명 / 계좌번호 / 예금주 분리
ALTER TABLE site_settings
  ADD COLUMN IF NOT EXISTS bank_name           VARCHAR(30) NOT NULL DEFAULT '농협',
  ADD COLUMN IF NOT EXISTS bank_account_number VARCHAR(50) NOT NULL DEFAULT '000-0000-0000-00',
  ADD COLUMN IF NOT EXISTS bank_account_holder VARCHAR(50) NOT NULL DEFAULT '김찬우';
DO $$
DECLARE m TEXT[];
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'site_settings' AND column_name = 'bank_account') THEN
    -- 예: '농협 000-0000-0000-00 (예금주: 김찬우)' → 은행/계좌/예금주
    SELECT regexp_match(bank_account, '^\s*(\S+)\s+([0-9][0-9 -]*[0-9])\s*(?:\(\s*(?:예금주\s*[:：]?\s*)?([^)]*)\))?\s*$')
      INTO m FROM site_settings WHERE id = 1;
    IF m IS NOT NULL THEN
      UPDATE site_settings SET bank_name = m[1], bank_account_number = m[2],
             bank_account_holder = COALESCE(NULLIF(trim(m[3]), ''), bank_account_holder) WHERE id = 1;
    END IF;
    ALTER TABLE site_settings DROP COLUMN bank_account;
  END IF;
END $$;

-- 3) 홈페이지 노코드 편집 항목
ALTER TABLE site_settings
  -- 메인 히어로 (배경 사진·오버레이·문구·버튼)
  ADD COLUMN IF NOT EXISTS hero_image_url        TEXT,
  ADD COLUMN IF NOT EXISTS hero_badge_text       VARCHAR(60)  NOT NULL DEFAULT 'DAWN DELIVERY 06:00 – 09:00',
  ADD COLUMN IF NOT EXISTS hero_button_text      VARCHAR(40)  NOT NULL DEFAULT '오늘의 반찬 보러가기 →',
  ADD COLUMN IF NOT EXISTS hero_overlay_opacity  SMALLINT     NOT NULL DEFAULT 60 CHECK (hero_overlay_opacity BETWEEN 0 AND 90),
  -- 프로모션·공지 배너
  ADD COLUMN IF NOT EXISTS promo_enabled         BOOLEAN      NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS promo_image_url       TEXT,
  ADD COLUMN IF NOT EXISTS promo_title           VARCHAR(100) NOT NULL DEFAULT '🎁 첫 주문 고객님께 감사의 마음을 담아',
  ADD COLUMN IF NOT EXISTS promo_subtitle        TEXT         NOT NULL DEFAULT '이번 주 신메뉴를 확인하고 새벽배송으로 만나보세요.',
  ADD COLUMN IF NOT EXISTS promo_button_text     VARCHAR(40)  NOT NULL DEFAULT '신메뉴 보러가기',
  ADD COLUMN IF NOT EXISTS promo_button_link     VARCHAR(300) NOT NULL DEFAULT '#menu',
  -- 섹션 제목·안내 문구
  ADD COLUMN IF NOT EXISTS menu_section_title    VARCHAR(100) NOT NULL DEFAULT '🍱 오늘의 반찬',
  ADD COLUMN IF NOT EXISTS menu_section_subtitle TEXT         NOT NULL DEFAULT '매일 새벽 조리해서 그날 바로 보내드려요.',
  ADD COLUMN IF NOT EXISTS mileage_banner_label  VARCHAR(60)  NOT NULL DEFAULT '🥕 단골 이웃 혜택',
  ADD COLUMN IF NOT EXISTS mileage_banner_title  VARCHAR(100) NOT NULL DEFAULT '마일리지 충전하면 {적립률}% 더 드려요',
  ADD COLUMN IF NOT EXISTS mileage_banner_desc   TEXT         NOT NULL DEFAULT '10만원 충전 시 {10만원보너스}P 추가 적립 · 충전한 마일리지로 간편하게 결제해요',
  ADD COLUMN IF NOT EXISTS area_section_title    VARCHAR(100) NOT NULL DEFAULT '우리 집도 새벽배송 되나요?',
  ADD COLUMN IF NOT EXISTS area_section_desc     TEXT         NOT NULL DEFAULT '현재 서울 도봉구·노원구 전 지역에 매일 새벽 06:00~09:00 사이 배송해 드려요.',
  ADD COLUMN IF NOT EXISTS delivery_notice       TEXT         NOT NULL DEFAULT '새벽배송 06:00 ~ 09:00 · 배송지역 서울 도봉구·노원구 · 새벽 배송비 무료',
  ADD COLUMN IF NOT EXISTS footer_business_info  TEXT         NOT NULL DEFAULT '사업자등록번호 000-00-00000 · 통신판매업신고 제0000-서울도봉-0000호';

-- =============================================================
-- v5: 토스페이먼츠 카드 결제
-- =============================================================

-- 1) 결제 시도 기록. 금액은 "결제창을 열기 전에" 서버가 DB 가격으로 계산해 여기에 고정하고,
--    승인 API 호출 직전에 토스가 돌려준 금액과 대조합니다 (금액 위변조 방지).
CREATE TABLE IF NOT EXISTS payments (
  id              BIGSERIAL PRIMARY KEY,
  toss_order_id   VARCHAR(64)  NOT NULL UNIQUE,                -- 토스에 넘기는 orderId (6~64자 영문·숫자·-_)
  user_id         BIGINT       NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  purpose         VARCHAR(10)  NOT NULL CHECK (purpose IN ('order','charge')),
  amount          INTEGER      NOT NULL CHECK (amount > 0),     -- 서버가 계산한 결제 금액
  order_name      VARCHAR(100) NOT NULL,
  payload         JSONB        NOT NULL,                        -- 주문 내용/충전 보너스 스냅샷 (공동현관 비번은 암호문만)
  status          VARCHAR(12)  NOT NULL DEFAULT 'ready'
                  CHECK (status IN ('ready','confirming','done','failed')),
  payment_key     VARCHAR(200) UNIQUE,
  method          VARCHAR(30),                                  -- 토스 응답의 결제수단 (카드, 간편결제 ...)
  receipt_url     TEXT,
  approved_at     TIMESTAMPTZ,
  result_ref      VARCHAR(40),                                  -- 만들어진 주문번호 또는 충전 요청 id
  fail_code       VARCHAR(60),
  fail_message    TEXT,
  created_at      TIMESTAMPTZ  NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ  NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS payments_user_idx ON payments (user_id);

-- 2) 결제 수단 표시 (주문: 마일리지/카드, 충전: 계좌이체/카드)
ALTER TABLE orders ADD COLUMN IF NOT EXISTS payment_method VARCHAR(10) NOT NULL DEFAULT 'mileage';
ALTER TABLE orders ADD COLUMN IF NOT EXISTS payment_key    VARCHAR(200);
ALTER TABLE mileage_requests ADD COLUMN IF NOT EXISTS payment_method VARCHAR(10) NOT NULL DEFAULT 'transfer';
ALTER TABLE mileage_requests ADD COLUMN IF NOT EXISTS payment_key    VARCHAR(200);
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'orders_payment_method_check') THEN
    ALTER TABLE orders ADD CONSTRAINT orders_payment_method_check CHECK (payment_method IN ('mileage','card'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'mileage_requests_payment_method_check') THEN
    ALTER TABLE mileage_requests ADD CONSTRAINT mileage_requests_payment_method_check
      CHECK (payment_method IN ('transfer','card'));
  END IF;
END $$;
-- 같은 카드 결제로 주문·충전이 두 번 생기지 않게
CREATE UNIQUE INDEX IF NOT EXISTS orders_payment_key_uq ON orders (payment_key) WHERE payment_key IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS mileage_requests_payment_key_uq ON mileage_requests (payment_key) WHERE payment_key IS NOT NULL;

-- =============================================================
-- v6: 반찬 상세 페이지 · 후기(리뷰)
-- =============================================================

-- 1) 상세 페이지 전용 정보 (관리자 메뉴 폼에서 편집)
ALTER TABLE menus ADD COLUMN IF NOT EXISTS detail_description TEXT NOT NULL DEFAULT '';  -- 상세 설명 (긴 글)
ALTER TABLE menus ADD COLUMN IF NOT EXISTS storage_tips       TEXT NOT NULL DEFAULT '';  -- 보관 팁
ALTER TABLE menus ADD COLUMN IF NOT EXISTS cooking_tips       TEXT NOT NULL DEFAULT '';  -- 데우기·조리·곁들임 팁

-- 2) 후기: 회원 1명당 반찬 1개에 후기 1개 (지우면 다시 쓸 수 있음)
CREATE TABLE IF NOT EXISTS reviews (
  id          BIGSERIAL    PRIMARY KEY,
  menu_id     BIGINT       NOT NULL REFERENCES menus(id) ON DELETE CASCADE,
  user_id     BIGINT       NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  user_name   VARCHAR(50)  NOT NULL,                                   -- 작성 시점 이름 (화면에는 가려서 표시)
  rating      SMALLINT     NOT NULL CHECK (rating BETWEEN 1 AND 5),
  content     TEXT         NOT NULL CHECK (char_length(content) BETWEEN 5 AND 500),
  created_at  TIMESTAMPTZ  NOT NULL DEFAULT now(),
  CONSTRAINT reviews_one_per_user UNIQUE (menu_id, user_id)
);
CREATE INDEX IF NOT EXISTS reviews_menu_idx ON reviews (menu_id, created_at DESC);
CREATE INDEX IF NOT EXISTS reviews_created_idx ON reviews (created_at DESC);

-- =============================================================
-- v7: 할인 · NEW/BEST/최다 판매 배지 · 오늘의 할인 배너
-- =============================================================
ALTER TABLE menus
  ADD COLUMN IF NOT EXISTS discount_rate  SMALLINT NOT NULL DEFAULT 0,   -- 할인율 % (0 = 할인 없음)
  ADD COLUMN IF NOT EXISTS is_new         BOOLEAN  NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS is_best        BOOLEAN  NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS is_top_seller  BOOLEAN  NOT NULL DEFAULT FALSE; -- 관리자가 직접 켠 '최다 판매' (자동 집계와 별개)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'menus_discount_rate_check') THEN
    ALTER TABLE menus ADD CONSTRAINT menus_discount_rate_check CHECK (discount_rate BETWEEN 0 AND 90);
  END IF;
END $$;

ALTER TABLE site_settings
  ADD COLUMN IF NOT EXISTS deal_banner_enabled     BOOLEAN      NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS deal_banner_title       VARCHAR(100) NOT NULL DEFAULT '🔥 오늘의 할인',
  ADD COLUMN IF NOT EXISTS deal_banner_subtitle    TEXT         NOT NULL DEFAULT '오늘의 할인 반찬을 한눈에 확인하고 바로 담아보세요!',
  ADD COLUMN IF NOT EXISTS deal_banner_button_text VARCHAR(40)  NOT NULL DEFAULT '할인 반찬 한눈에 보기',
  -- 누적 판매량 상위 N개 메뉴에 '최다 판매' 자동 표시 (0 = 자동 표시 끔)
  ADD COLUMN IF NOT EXISTS top_seller_count        SMALLINT     NOT NULL DEFAULT 3 CHECK (top_seller_count BETWEEN 0 AND 20);

-- v8: 오늘의 할인 창이 "전체 목록 + 바로 담기"로 바뀜 → 예전 기본 문구 그대로인 경우만 새 문구로 (사장님이 고친 문구는 유지)
ALTER TABLE site_settings ALTER COLUMN deal_banner_subtitle SET DEFAULT '오늘의 할인 반찬을 한눈에 확인하고 바로 담아보세요!';
ALTER TABLE site_settings ALTER COLUMN deal_banner_button_text SET DEFAULT '할인 반찬 한눈에 보기';
UPDATE site_settings SET deal_banner_subtitle = '오늘의 할인 반찬을 한눈에 확인하고 바로 담아보세요!'
 WHERE deal_banner_subtitle = '원하는 가짓수와 예산만 고르면, 오늘 할인 반찬으로 딱 맞게 담아 드려요.';
UPDATE site_settings SET deal_banner_button_text = '할인 반찬 한눈에 보기' WHERE deal_banner_button_text = '할인 반찬 골라담기';

-- =============================================================
-- v9: 배송 방식 3가지 (새벽배송 무료 / 지정시간 배송 / 즉시배송)
-- =============================================================
ALTER TABLE site_settings
  ADD COLUMN IF NOT EXISTS scheduled_delivery_fee INTEGER NOT NULL DEFAULT 3000,  -- 지정시간 배송비 (원)
  ADD COLUMN IF NOT EXISTS express_delivery_fee   INTEGER NOT NULL DEFAULT 5000;  -- 즉시배송비 (원)

ALTER TABLE orders
  ADD COLUMN IF NOT EXISTS delivery_type VARCHAR(10) NOT NULL DEFAULT 'dawn',  -- dawn / scheduled / express
  ADD COLUMN IF NOT EXISTS delivery_fee  INTEGER     NOT NULL DEFAULT 0,       -- total_amount 에 포함된 배송비
  ADD COLUMN IF NOT EXISTS scheduled_at  TIMESTAMPTZ;                          -- 지정시간 배송 희망 일시

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'site_settings_delivery_fee_check') THEN
    ALTER TABLE site_settings ADD CONSTRAINT site_settings_delivery_fee_check
      CHECK (scheduled_delivery_fee BETWEEN 0 AND 100000 AND express_delivery_fee BETWEEN 0 AND 100000);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'orders_delivery_type_check') THEN
    ALTER TABLE orders ADD CONSTRAINT orders_delivery_type_check CHECK (
      delivery_type IN ('dawn','scheduled','express')
      AND delivery_fee >= 0
      AND (delivery_type <> 'scheduled' OR scheduled_at IS NOT NULL)
    );
  END IF;
  -- 06:00~09:00 시간 제한은 이제 새벽배송에만 적용
  IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'orders_dawn_window') THEN
    ALTER TABLE orders DROP CONSTRAINT orders_dawn_window;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'orders_dawn_window_v2') THEN
    ALTER TABLE orders ADD CONSTRAINT orders_dawn_window_v2 CHECK (
      delivery_type <> 'dawn'
      OR (delivery_window_start >= '06:00' AND delivery_window_end <= '09:00' AND delivery_window_start < delivery_window_end)
    );
  END IF;
END $$;

-- =============================================================
-- v10: 고객·주문 분석용 법정동 (카카오 우편번호 bname / 주소검색 API 로 채움)
-- =============================================================
ALTER TABLE users  ADD COLUMN IF NOT EXISTS bname VARCHAR(30);   -- 예: 방학동
ALTER TABLE orders ADD COLUMN IF NOT EXISTS bname VARCHAR(30);   -- 주문 시점 스냅샷
CREATE INDEX IF NOT EXISTS orders_created_idx ON orders (created_at);

-- =============================================================
-- v11: 주문 지도용 주소 → 좌표 캐시 (카카오 주소검색 결과를 저장해 같은 주소는 다시 호출하지 않음)
-- =============================================================
CREATE TABLE IF NOT EXISTS geocode_cache (
  address_key  TEXT         PRIMARY KEY,           -- 괄호(단지명) 뗀 정규화 주소
  lat          DOUBLE PRECISION NOT NULL,
  lng          DOUBLE PRECISION NOT NULL,
  ok           BOOLEAN      NOT NULL,              -- false = 찾지 못해 기본 좌표(방학역)로 대체
  updated_at   TIMESTAMPTZ  NOT NULL DEFAULT now()
);

-- v12: 좌표를 어떤 방법으로 찾았는지 (address = 주소검색, keyword = 키워드검색, fallback = 기본 좌표)
ALTER TABLE geocode_cache ADD COLUMN IF NOT EXISTS source VARCHAR(10) NOT NULL DEFAULT 'address';
UPDATE geocode_cache SET source = 'fallback' WHERE ok = false AND source = 'address';

-- =============================================================
-- v13: 관리자 휴대폰 주문 알림 (Web Push 구독 기기)
--   - 관리자가 [🔔 휴대폰 주문 알림 켜기]를 누른 기기마다 한 줄
--   - 앱(src/lib/push.ts)도 처음 쓸 때 같은 문장으로 자동 생성하므로 이 스크립트를 안 돌려도 동작
-- =============================================================
CREATE TABLE IF NOT EXISTS admin_push_subscriptions (
  id            BIGSERIAL    PRIMARY KEY,
  endpoint      TEXT         NOT NULL UNIQUE,        -- 브라우저 푸시 서버 주소 (기기마다 다름)
  p256dh        TEXT         NOT NULL,               -- 암호화용 공개키
  auth          TEXT         NOT NULL,               -- 암호화용 비밀값
  user_agent    TEXT,                                -- 어떤 기기인지 (관리용)
  created_at    TIMESTAMPTZ  NOT NULL DEFAULT now(),
  last_sent_at  TIMESTAMPTZ
);
