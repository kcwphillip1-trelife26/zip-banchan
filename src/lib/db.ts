import "server-only";
import { neon, type NeonQueryFunction } from "@neondatabase/serverless";
import { serverEnv } from "./server-env";
import { salePrice } from "./menu-constants";
import { decryptField } from "./crypto";
import type { OrderStatus } from "./menu-constants";
import type { DeliveryType } from "./delivery";

let client: NeonQueryFunction<false, false> | null = null;

/** Neon HTTP 클라이언트 (서버 전용). 사용: await sql()`SELECT ...` */
export function sql() {
  if (!client) client = neon(serverEnv.databaseUrl());
  return client;
}

/* ============================ 사이트 설정 ============================ */

export type SiteSettings = {
  logo_image_url: string | null;
  store_name: string;
  hero_title: string;
  hero_subtitle: string;
  top_banner_notice: string;
  order_cutoff_time: string; // "HH:MM"
  mileage_bonus_rate: string; // numeric → 문자열
  footer_phone: string | null;
  footer_email: string | null;
  footer_address: string | null;
  owner_name: string;
  // 입금 계좌
  bank_name: string;
  bank_account_number: string;
  bank_account_holder: string;
  // 메인 히어로
  hero_image_url: string | null;
  hero_badge_text: string;
  hero_button_text: string;
  hero_overlay_opacity: number;
  // 프로모션 배너
  promo_enabled: boolean;
  promo_image_url: string | null;
  promo_title: string;
  promo_subtitle: string;
  promo_button_text: string;
  promo_button_link: string;
  // 섹션 문구
  menu_section_title: string;
  menu_section_subtitle: string;
  mileage_banner_label: string;
  mileage_banner_title: string;
  mileage_banner_desc: string;
  area_section_title: string;
  area_section_desc: string;
  delivery_notice: string;
  footer_business_info: string;
  // 오늘의 할인 배너 · 최다 판매 자동 표시
  deal_banner_enabled: boolean;
  deal_banner_title: string;
  deal_banner_subtitle: string;
  deal_banner_button_text: string;
  top_seller_count: number;
  // 배송비 (새벽배송은 항상 무료)
  scheduled_delivery_fee: number;
  express_delivery_fee: number;
};

export async function getSiteSettings(): Promise<SiteSettings> {
  const rows = (await sql()`
    SELECT logo_image_url, store_name, hero_title, hero_subtitle, top_banner_notice,
           to_char(order_cutoff_time, 'HH24:MI') AS order_cutoff_time,
           mileage_bonus_rate, footer_phone, footer_email, footer_address, owner_name,
           bank_name, bank_account_number, bank_account_holder,
           hero_image_url, hero_badge_text, hero_button_text, hero_overlay_opacity,
           promo_enabled, promo_image_url, promo_title, promo_subtitle, promo_button_text, promo_button_link,
           menu_section_title, menu_section_subtitle, mileage_banner_label, mileage_banner_title,
           mileage_banner_desc, area_section_title, area_section_desc, delivery_notice, footer_business_info,
           deal_banner_enabled, deal_banner_title, deal_banner_subtitle, deal_banner_button_text, top_seller_count,
           scheduled_delivery_fee, express_delivery_fee
    FROM site_settings WHERE id = 1
  `) as SiteSettings[];
  if (!rows[0]) throw new Error("site_settings 기본 행이 없습니다. npm run db:init 을 실행하세요.");
  return rows[0];
}

/* ============================ 카테고리 ============================ */

export type Category = { id: number; name: string; emoji: string; sort_order: number; menu_count: number };

export async function getCategories(): Promise<Category[]> {
  return (await sql()`
    SELECT c.id, c.name, c.emoji, c.sort_order,
           (SELECT count(*) FROM menus m WHERE m.category = c.name)::int AS menu_count
    FROM menu_categories c ORDER BY c.sort_order, c.id
  `) as Category[];
}

export async function getCategoryNames(): Promise<string[]> {
  const rows = (await sql()`SELECT name FROM menu_categories ORDER BY sort_order, id`) as { name: string }[];
  return rows.map((r) => r.name);
}

/* ============================ 메뉴 ============================ */

export type Menu = {
  id: number;
  name: string;
  category: string;
  price: number;
  ingredients: string;
  allergens: string[];
  tags: string[];
  spice_level: number;
  shelf_life_days: number;
  description: string;
  image_url: string | null;
  is_sold_out: boolean;
  has_embedding: boolean;
  detail_description: string;
  storage_tips: string;
  cooking_tips: string;
  rating_avg: number | null; // 후기 평균 별점 (소수 1자리), 후기 없으면 null
  review_count: number;
  // 할인
  discount_rate: number; // %
  sale_price: number; // 할인 적용가 (할인 없으면 price 와 같음)
  // 배지
  is_new: boolean;
  is_best: boolean;
  is_top_seller: boolean; // 관리자가 직접 켠 값
  sold_qty: number; // 누적 판매 수량 (결제 완료~배송 완료 주문, 취소 제외)
  sales_rank: number | null; // 판매 순위 (판매 0개면 null)
  top_seller_auto: boolean; // 판매 순위 상위 N 이내라 자동 표시
  top_seller: boolean; // 화면에 '최다 판매' 를 실제로 표시할지 (직접 ON 또는 자동)
  category_emoji: string;
};

async function queryMenus(id: number | null): Promise<Menu[]> {
  const rows = (await sql()`
    WITH sales AS (
      -- 결제 완료 이후 주문만 (결제 대기·취소 제외), 지금 있는 메뉴만
      SELECT (i->>'menu_id')::bigint AS menu_id, sum((i->>'qty')::int) AS qty, max(o.created_at) AS last_at
      FROM orders o, jsonb_array_elements(o.items) AS i
      WHERE o.status NOT IN ('pending', 'cancelled')
        AND (i->>'menu_id')::bigint IN (SELECT id FROM menus)
      GROUP BY 1
    ), ranked AS (
      -- 동점이면 최근에 팔린 메뉴가 앞 → 설정한 개수만큼만 정확히 배지가 붙음
      SELECT menu_id, qty, row_number() OVER (ORDER BY qty DESC, last_at DESC, menu_id) AS rk FROM sales WHERE qty > 0
    ), rv AS (
      SELECT menu_id, avg(rating) AS avg, count(*) AS n FROM reviews GROUP BY menu_id
    )
    SELECT m.id::int, m.name, m.category, m.price, m.ingredients, m.allergens, m.tags, m.spice_level,
           m.shelf_life_days, m.description, m.image_url, m.is_sold_out,
           (m.embedding IS NOT NULL) AS has_embedding,
           m.detail_description, m.storage_tips, m.cooking_tips,
           round(rv.avg, 1)::float AS rating_avg, COALESCE(rv.n, 0)::int AS review_count,
           m.discount_rate::int, m.is_new, m.is_best, m.is_top_seller,
           COALESCE(rk.qty, 0)::int AS sold_qty, rk.rk::int AS sales_rank,
           COALESCE(rk.rk <= s.top_seller_count, false) AS top_seller_auto,
           COALESCE(c.emoji, '🍱') AS category_emoji
    FROM menus m
    CROSS JOIN (SELECT top_seller_count FROM site_settings WHERE id = 1) s
    LEFT JOIN menu_categories c ON c.name = m.category
    LEFT JOIN rv ON rv.menu_id = m.id
    LEFT JOIN ranked rk ON rk.menu_id = m.id
    WHERE ${id}::bigint IS NULL OR m.id = ${id}::bigint
    ORDER BY c.sort_order NULLS LAST, m.id
  `) as Omit<Menu, "sale_price" | "top_seller">[];
  return rows.map((m) => ({ ...m, sale_price: salePrice(m.price, m.discount_rate), top_seller: m.is_top_seller || m.top_seller_auto }));
}

export function getMenus(): Promise<Menu[]> {
  return queryMenus(null);
}

export async function getMenu(id: number): Promise<Menu | null> {
  return (await queryMenus(id))[0] ?? null;
}

/* ============================ 후기 ============================ */

export type Review = {
  id: number;
  user_id: number;
  user_name: string;
  rating: number;
  content: string;
  created_at: string;
};

/** 손님 화면용: 이름은 가운데를 가려서 (김찬우 → 김*우) */
export function maskName(name: string) {
  const c = [...name];
  if (c.length <= 1) return name;
  if (c.length === 2) return `${c[0]}*`;
  return c[0] + "*".repeat(c.length - 2) + c[c.length - 1];
}

export async function getReviews(menuId: number): Promise<Review[]> {
  return (await sql()`
    SELECT id::int, user_id::int, user_name, rating, content,
           to_char(created_at AT TIME ZONE 'Asia/Seoul', 'YYYY.MM.DD') AS created_at
    FROM reviews WHERE menu_id = ${menuId}
    ORDER BY created_at DESC
    LIMIT 100
  `) as Review[];
}

/** 별점별 후기 수 [1점, 2점, 3점, 4점, 5점] */
export async function getRatingDistribution(menuId: number): Promise<number[]> {
  const rows = (await sql()`
    SELECT rating::int, count(*)::int AS n FROM reviews WHERE menu_id = ${menuId} GROUP BY rating
  `) as { rating: number; n: number }[];
  return [1, 2, 3, 4, 5].map((r) => rows.find((x) => x.rating === r)?.n ?? 0);
}

export type AdminReview = Review & { menu_id: number; menu_name: string; user_login_id: string };

export async function getAdminReviews(opts: { q: string; maxRating: number | null; menuId: number | null }): Promise<AdminReview[]> {
  const like = `%${opts.q.replace(/[%_\\]/g, "\\$&")}%`;
  return (await sql()`
    SELECT r.id::int, r.user_id::int, r.user_name, r.rating, r.content,
           to_char(r.created_at AT TIME ZONE 'Asia/Seoul', 'YYYY-MM-DD HH24:MI') AS created_at,
           r.menu_id::int, m.name AS menu_name, u.login_id AS user_login_id
    FROM reviews r JOIN menus m ON m.id = r.menu_id JOIN users u ON u.id = r.user_id
    WHERE (${opts.q}::text = '' OR r.content ILIKE ${like} OR r.user_name ILIKE ${like} OR m.name ILIKE ${like})
      AND (${opts.maxRating}::int IS NULL OR r.rating <= ${opts.maxRating}::int)
      AND (${opts.menuId}::bigint IS NULL OR r.menu_id = ${opts.menuId}::bigint)
    ORDER BY r.created_at DESC
    LIMIT 300
  `) as AdminReview[];
}

/* ============================ 대시보드 ============================ */

export type DashboardCounts = {
  menus: number;
  users: number;
  tomorrow_orders: number;
  pending_mileage: number;
};

export async function getDashboardCounts(): Promise<DashboardCounts> {
  const rows = (await sql()`
    SELECT
      (SELECT count(*) FROM menus)::int AS menus,
      (SELECT count(*) FROM users)::int AS users,
      (SELECT count(*) FROM orders
        WHERE status <> 'cancelled'
          AND delivery_date = (now() AT TIME ZONE 'Asia/Seoul')::date + 1)::int AS tomorrow_orders,
      (SELECT count(*) FROM mileage_requests WHERE status = 'pending')::int AS pending_mileage
  `) as DashboardCounts[];
  return rows[0];
}

/* ============================ 주문 (관리자) ============================ */

export type AdminOrder = {
  id: number;
  order_no: string;
  items: { menu_id: number; name: string; price: number; qty: number }[];
  total_amount: number;
  used_mileage: number;
  delivery_date: string;
  delivery_window: string;
  recipient_name: string;
  recipient_phone: string;
  postcode: string;
  address: string;
  address_detail: string;
  entrance_password: string | null; // 복호화된 값 (관리자 화면 전용)
  delivery_note: string | null;
  door_location: string | null;
  status: OrderStatus;
  created_at: string;
  user_login_id: string;
  emergency_contact_name: string | null;
  emergency_contact_phone: string | null;
  payment_method: "mileage" | "card";
  delivery_type: DeliveryType;
  delivery_fee: number;
  scheduled_at: string | null; // "MM/DD(요일) HH:MM" (KST)
};

/** KST 기준 오늘 날짜 (YYYY-MM-DD) */
export function todayKST(): string {
  return new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10);
}

/** KST 기준 내일 날짜 (YYYY-MM-DD) */
export function tomorrowKST(): string {
  const now = new Date(Date.now() + 9 * 3600_000 + 24 * 3600_000);
  return now.toISOString().slice(0, 10);
}

export async function getOrdersForDate(date: string): Promise<AdminOrder[]> {
  const rows = (await sql()`
    SELECT o.id::int, o.order_no, o.items, o.total_amount, o.used_mileage,
           to_char(o.delivery_date, 'YYYY-MM-DD') AS delivery_date,
           CASE WHEN o.delivery_window_start = o.delivery_window_end THEN to_char(o.delivery_window_start, 'HH24:MI')
                ELSE to_char(o.delivery_window_start, 'HH24:MI') || ' ~ ' || to_char(o.delivery_window_end, 'HH24:MI') END AS delivery_window,
           o.recipient_name, o.recipient_phone, o.postcode, o.address, o.address_detail,
           o.entrance_password_enc, o.delivery_note, o.door_location, o.status,
           to_char(o.created_at AT TIME ZONE 'Asia/Seoul', 'MM/DD HH24:MI') AS created_at,
           u.login_id AS user_login_id,
           COALESCE(o.emergency_contact_name, u.emergency_contact_name) AS emergency_contact_name,
           COALESCE(o.emergency_contact_phone, u.emergency_contact_phone) AS emergency_contact_phone,
           o.payment_method, o.delivery_type, o.delivery_fee,
           to_char(o.scheduled_at AT TIME ZONE 'Asia/Seoul', 'MM/DD HH24:MI') AS scheduled_at
    FROM orders o JOIN users u ON u.id = o.user_id
    WHERE o.delivery_date = ${date}::date
    -- 취소는 맨 뒤, 즉시배송 → 지정시간(이른 시간 순) → 새벽배송(우편번호 동선 순)
    ORDER BY (o.status = 'cancelled'),
             CASE o.delivery_type WHEN 'express' THEN 0 WHEN 'scheduled' THEN 1 ELSE 2 END,
             o.scheduled_at NULLS LAST, o.postcode, o.address, o.id
  `) as (Omit<AdminOrder, "entrance_password"> & { entrance_password_enc: string | null })[];

  return rows.map(({ entrance_password_enc, ...o }) => ({
    ...o,
    entrance_password: decryptField(entrance_password_enc),
  }));
}

/* ============================ 회원·마일리지 (관리자) ============================ */

export type AdminMember = {
  id: number;
  login_id: string;
  name: string;
  phone: string;
  email: string | null;
  postcode: string;
  address: string;
  address_detail: string;
  entrance_password: string | null; // 복호화된 값
  emergency_contact_name: string | null;
  emergency_contact_phone: string | null;
  mileage_balance: number;
  created_at: string;
};

export async function getMembers(q: string): Promise<AdminMember[]> {
  const like = `%${q.replace(/[%_\\]/g, "\\$&")}%`;
  const rows = (await sql()`
    SELECT id::int, login_id, name, phone, email, postcode, address, address_detail,
           entrance_password_enc, emergency_contact_name, emergency_contact_phone, mileage_balance,
           to_char(created_at AT TIME ZONE 'Asia/Seoul', 'YYYY-MM-DD') AS created_at
    FROM users
    WHERE ${q}::text = '' OR name ILIKE ${like} OR login_id ILIKE ${like} OR phone ILIKE ${like}
    ORDER BY id DESC
    LIMIT 200
  `) as (Omit<AdminMember, "entrance_password"> & { entrance_password_enc: string | null })[];

  return rows.map(({ entrance_password_enc, ...m }) => ({
    ...m,
    entrance_password: decryptField(entrance_password_enc),
  }));
}

export type MileageRequest = {
  id: number;
  user_id: number;
  user_name: string;
  user_login_id: string;
  amount: number;
  bonus_rate: string;
  bonus_amount: number;
  depositor_name: string | null;
  status: "pending" | "approved" | "rejected";
  requested_at: string;
  processed_at: string | null;
  current_balance: number;
  payment_method: "transfer" | "card";
};

export async function getMileageRequests(): Promise<MileageRequest[]> {
  return (await sql()`
    SELECT r.id::int, r.user_id::int, u.name AS user_name, u.login_id AS user_login_id,
           r.amount, r.bonus_rate, r.bonus_amount, r.depositor_name, r.status,
           to_char(r.requested_at AT TIME ZONE 'Asia/Seoul', 'YYYY-MM-DD HH24:MI') AS requested_at,
           to_char(r.processed_at AT TIME ZONE 'Asia/Seoul', 'YYYY-MM-DD HH24:MI') AS processed_at,
           u.mileage_balance AS current_balance, r.payment_method
    FROM mileage_requests r JOIN users u ON u.id = r.user_id
    ORDER BY (r.status = 'pending') DESC, r.requested_at DESC
    LIMIT 200
  `) as MileageRequest[];
}

/* ============================ 손님 (마이페이지) ============================ */

export type MyOrder = {
  order_no: string;
  items: { name: string; price: number; qty: number }[];
  total_amount: number;
  delivery_date: string;
  delivery_window: string;
  status: OrderStatus;
  created_at: string;
  payment_method: "mileage" | "card";
  delivery_type: DeliveryType;
  delivery_fee: number;
};

export async function getMyOrders(userId: number): Promise<MyOrder[]> {
  return (await sql()`
    SELECT order_no, items, total_amount,
           to_char(delivery_date, 'YYYY-MM-DD') AS delivery_date,
           CASE WHEN delivery_window_start = delivery_window_end THEN to_char(delivery_window_start, 'HH24:MI')
                ELSE to_char(delivery_window_start, 'HH24:MI') || ' ~ ' || to_char(delivery_window_end, 'HH24:MI') END AS delivery_window,
           status, to_char(created_at AT TIME ZONE 'Asia/Seoul', 'YYYY-MM-DD HH24:MI') AS created_at, payment_method,
           delivery_type, delivery_fee
    FROM orders WHERE user_id = ${userId}
    ORDER BY created_at DESC LIMIT 20
  `) as MyOrder[];
}

export type MyMileageRequest = {
  amount: number;
  bonus_amount: number;
  status: "pending" | "approved" | "rejected";
  admin_memo: string | null;
  requested_at: string;
  payment_method: "transfer" | "card";
};

export async function getMyMileageRequests(userId: number): Promise<MyMileageRequest[]> {
  return (await sql()`
    SELECT amount, bonus_amount, status, admin_memo, payment_method,
           to_char(requested_at AT TIME ZONE 'Asia/Seoul', 'YYYY-MM-DD HH24:MI') AS requested_at
    FROM mileage_requests WHERE user_id = ${userId}
    ORDER BY requested_at DESC LIMIT 20
  `) as MyMileageRequest[];
}
