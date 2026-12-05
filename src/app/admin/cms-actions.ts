"use server";

/**
 * 관리자 CMS Server Actions.
 * Server Action 은 외부에서 직접 호출될 수 있는 공개 엔드포인트이므로
 * 모든 함수 맨 앞에서 requireAdmin() 으로 세션을 다시 검증합니다.
 */
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdmin } from "@/lib/admin-auth";
import { sql } from "@/lib/db";
import { imageIdFromUrl } from "@/lib/images";
import { ORDER_STATUSES, type OrderStatus } from "@/lib/menu-constants";
import { createEmbedding } from "@/lib/openai";
import { menuEmbeddingText } from "@/lib/menu-embedding";

export type ActionResult = { ok: boolean; message: string };

const internalImageUrl = z
  .string()
  .trim()
  .transform((v) => (v === "" ? null : v))
  .refine((v) => v === null || imageIdFromUrl(v) !== null, "이미지 주소가 올바르지 않습니다.");

const commaList = z
  .string()
  .default("")
  .transform((v) =>
    [...new Set(v.split(/[,，]/).map((s) => s.trim()).filter(Boolean))].slice(0, 20)
  );

function firstError(err: z.ZodError) {
  const i = err.issues[0];
  if (process.env.NODE_ENV !== "production") console.warn("[cms validation]", i?.path, i?.message);
  return i?.message ?? "입력값을 확인해 주세요.";
}

/** 더 이상 어디에서도 쓰지 않는 업로드 이미지를 정리 */
async function deleteImageIfUnused(url: string | null | undefined) {
  const id = imageIdFromUrl(url);
  if (!id) return;
  await sql()`
    DELETE FROM uploaded_images WHERE id = ${id}::uuid
      AND NOT EXISTS (SELECT 1 FROM menus WHERE image_url = ${url})
      AND NOT EXISTS (SELECT 1 FROM site_settings
                      WHERE ${url} IN (logo_image_url, hero_image_url, promo_image_url))
  `;
}

/* ============================ 1. 가게 디자인·문구 ============================ */

const text = (max: number, required?: string) =>
  required ? z.string().trim().min(1, required).max(max, `${max}자 이내로 입력해 주세요.`) : z.string().trim().max(max, `${max}자 이내로 입력해 주세요.`);

const settingsSchema = z.object({
  // 가게 기본
  logo_image_url: internalImageUrl,
  store_name: text(100, "가게 이름을 입력해 주세요."),
  top_banner_notice: text(200),
  order_cutoff_time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "주문 마감 시간을 확인해 주세요."),
  mileage_bonus_rate: z.coerce
    .number({ error: "보너스율은 숫자로 입력해 주세요." })
    .min(0, "보너스율은 0% 이상이어야 합니다.")
    .max(100, "보너스율은 100% 이하여야 합니다."),
  // 입금 계좌
  bank_name: text(30, "입금 은행명을 입력해 주세요."),
  bank_account_number: z
    .string()
    .trim()
    .regex(/^[0-9][0-9 -]{4,40}[0-9]$/, "계좌번호는 숫자와 - 만 입력해 주세요."),
  bank_account_holder: text(50, "예금주명을 입력해 주세요."),
  // 메인 히어로
  hero_image_url: internalImageUrl,
  hero_badge_text: text(60),
  hero_title: text(200, "메인 배너 제목을 입력해 주세요."),
  hero_subtitle: text(300),
  hero_button_text: text(40, "히어로 버튼 문구를 입력해 주세요."),
  hero_overlay_opacity: z.coerce.number().int().min(0).max(90),
  // 프로모션 배너
  // 섹션 문구
  menu_section_title: text(100, "반찬 목록 제목을 입력해 주세요."),
  menu_section_subtitle: text(300),
  mileage_banner_label: text(60),
  mileage_banner_title: text(100),
  mileage_banner_desc: text(300),
  area_section_title: text(100),
  area_section_desc: text(300),
  delivery_notice: text(300),
  // 푸터
  owner_name: text(50, "대표자명을 입력해 주세요."),
  footer_address: text(300),
  footer_phone: text(30),
  footer_email: text(255),
  footer_business_info: text(500),
  deal_banner_enabled: z.preprocess((v) => v === "on" || v === "true", z.boolean()),
  deal_banner_title: text(100),
  deal_banner_subtitle: text(300),
  deal_banner_button_text: text(40),
  scheduled_delivery_fee: z.coerce.number({ error: "배송비는 숫자로 입력해 주세요." }).int("배송비는 원 단위 정수로 입력해 주세요.").min(0, "배송비는 0원 이상이어야 해요.").max(100_000, "배송비는 10만원까지 입력할 수 있어요."),
  express_delivery_fee: z.coerce.number({ error: "배송비는 숫자로 입력해 주세요." }).int("배송비는 원 단위 정수로 입력해 주세요.").min(0, "배송비는 0원 이상이어야 해요.").max(100_000, "배송비는 10만원까지 입력할 수 있어요."),
  top_seller_count: z.coerce.number({ error: "최다 판매 표시 개수는 숫자로 입력해 주세요." }).int().min(0, "0~20 사이로 입력해 주세요.").max(20, "0~20 사이로 입력해 주세요."),
});

export async function saveSiteSettings(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  await requireAdmin();
  const parsed = settingsSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { ok: false, message: firstError(parsed.error) };
  const s = parsed.data;
  if (s.deal_banner_enabled && !s.deal_banner_title) return { ok: false, message: "오늘의 할인 배너를 켜려면 배너 제목을 입력해 주세요." };

  const prev = (await sql()`
    SELECT logo_image_url, hero_image_url FROM site_settings WHERE id = 1
  `) as { logo_image_url: string | null; hero_image_url: string | null }[];

  await sql()`
    UPDATE site_settings SET
      logo_image_url = ${s.logo_image_url}, store_name = ${s.store_name},
      top_banner_notice = ${s.top_banner_notice},
      order_cutoff_time = ${s.order_cutoff_time}::time, mileage_bonus_rate = ${s.mileage_bonus_rate},
      bank_name = ${s.bank_name}, bank_account_number = ${s.bank_account_number}, bank_account_holder = ${s.bank_account_holder},
      hero_image_url = ${s.hero_image_url}, hero_badge_text = ${s.hero_badge_text}, hero_title = ${s.hero_title},
      hero_subtitle = ${s.hero_subtitle}, hero_button_text = ${s.hero_button_text}, hero_overlay_opacity = ${s.hero_overlay_opacity},
      menu_section_title = ${s.menu_section_title}, menu_section_subtitle = ${s.menu_section_subtitle},
      mileage_banner_label = ${s.mileage_banner_label}, mileage_banner_title = ${s.mileage_banner_title},
      mileage_banner_desc = ${s.mileage_banner_desc}, area_section_title = ${s.area_section_title},
      area_section_desc = ${s.area_section_desc}, delivery_notice = ${s.delivery_notice},
      owner_name = ${s.owner_name}, footer_address = ${s.footer_address || null}, footer_phone = ${s.footer_phone || null},
      footer_email = ${s.footer_email || null}, footer_business_info = ${s.footer_business_info},
      deal_banner_enabled = ${s.deal_banner_enabled}, deal_banner_title = ${s.deal_banner_title},
      deal_banner_subtitle = ${s.deal_banner_subtitle}, deal_banner_button_text = ${s.deal_banner_button_text || "할인 반찬 한눈에 보기"},
      top_seller_count = ${s.top_seller_count},
      scheduled_delivery_fee = ${s.scheduled_delivery_fee}, express_delivery_fee = ${s.express_delivery_fee},
      updated_at = now()
    WHERE id = 1
  `;
  const p = prev[0];
  if (p) {
    if (p.logo_image_url !== s.logo_image_url) await deleteImageIfUnused(p.logo_image_url);
    if (p.hero_image_url !== s.hero_image_url) await deleteImageIfUnused(p.hero_image_url);
  }

  revalidatePath("/", "layout"); // 쇼핑몰 전체 즉시 반영
  return { ok: true, message: "저장되었습니다. 쇼핑몰 화면에 바로 반영되었어요." };
}

/* ============================ 2. 반찬 메뉴 ============================ */

const menuSchema = z.object({
  id: z.coerce.number().int().positive().optional(),
  name: z.string().trim().min(1, "메뉴 이름을 입력해 주세요.").max(100),
  category: z.string().trim().min(1, "카테고리를 선택해 주세요.").max(30),
  price: z.coerce.number({ error: "가격은 숫자로 입력해 주세요." }).int("가격은 원 단위 정수로 입력해 주세요.").min(0).max(10_000_000),
  ingredients: z.string().trim().max(500),
  allergens: commaList,
  tags: commaList,
  spice_level: z.coerce.number().int().min(0).max(3),
  shelf_life_days: z.coerce.number({ error: "보관일수를 입력해 주세요." }).int().min(1, "보관일수는 1일 이상").max(365),
  description: z.string().trim().max(2000),
  detail_description: z.string().trim().max(5000).default(""),
  storage_tips: z.string().trim().max(1000).default(""),
  cooking_tips: z.string().trim().max(1000).default(""),
  image_url: internalImageUrl,
  is_sold_out: z.preprocess((v) => v === "on" || v === "true", z.boolean()),
  discount_rate: z.coerce
    .number({ error: "할인율은 숫자로 입력해 주세요." })
    .int("할인율은 정수(%)로 입력해 주세요.")
    .min(0, "할인율은 0% 이상이어야 해요.")
    .max(90, "할인율은 90%까지 입력할 수 있어요.")
    .default(0),
  is_new: z.preprocess((v) => v === "on" || v === "true", z.boolean()),
  is_best: z.preprocess((v) => v === "on" || v === "true", z.boolean()),
  is_top_seller: z.preprocess((v) => v === "on" || v === "true", z.boolean()),
});

export async function saveMenu(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  await requireAdmin();
  const raw = Object.fromEntries(formData);
  if (raw.id === "") delete raw.id;
  const parsed = menuSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, message: firstError(parsed.error) };
  const m = parsed.data;
  if (!(await categoryExists(m.category))) return { ok: false, message: "없는 카테고리예요. 카테고리를 다시 골라 주세요." };

  // AI 추천용 임베딩: 메뉴의 의미를 담은 텍스트를 1536차원 벡터로 변환
  const embedText = menuEmbeddingText(m);

  let vector: string | null = null;
  let embedWarning = "";
  try {
    vector = `[${(await createEmbedding(embedText)).join(",")}]`;
  } catch {
    embedWarning = " (AI 추천용 벡터 생성은 실패했어요. 다시 저장하면 재시도합니다.)";
  }

  if (m.id) {
    const prev = (await sql()`SELECT image_url FROM menus WHERE id = ${m.id}`) as { image_url: string | null }[];
    if (!prev[0]) return { ok: false, message: "수정할 메뉴를 찾을 수 없습니다." };
    await sql()`
      UPDATE menus SET
        name = ${m.name}, category = ${m.category}, price = ${m.price},
        ingredients = ${m.ingredients}, allergens = ${m.allergens}, tags = ${m.tags},
        spice_level = ${m.spice_level}, shelf_life_days = ${m.shelf_life_days},
        description = ${m.description}, image_url = ${m.image_url}, is_sold_out = ${m.is_sold_out},
        detail_description = ${m.detail_description}, storage_tips = ${m.storage_tips}, cooking_tips = ${m.cooking_tips},
        discount_rate = ${m.discount_rate}, is_new = ${m.is_new}, is_best = ${m.is_best}, is_top_seller = ${m.is_top_seller},
        embedding = COALESCE(${vector}::vector, embedding),
        updated_at = now()
      WHERE id = ${m.id}
    `;
    if (prev[0].image_url !== m.image_url) await deleteImageIfUnused(prev[0].image_url);
  } else {
    await sql()`
      INSERT INTO menus (name, category, price, ingredients, allergens, tags, spice_level,
                         shelf_life_days, description, image_url, is_sold_out, embedding,
                         detail_description, storage_tips, cooking_tips,
                         discount_rate, is_new, is_best, is_top_seller)
      VALUES (${m.name}, ${m.category}, ${m.price}, ${m.ingredients}, ${m.allergens}, ${m.tags},
              ${m.spice_level}, ${m.shelf_life_days}, ${m.description}, ${m.image_url},
              ${m.is_sold_out}, ${vector}::vector, ${m.detail_description}, ${m.storage_tips}, ${m.cooking_tips},
              ${m.discount_rate}, ${m.is_new}, ${m.is_best}, ${m.is_top_seller})
    `;
  }

  revalidatePath("/");
  revalidatePath("/admin/menus");
  if (m.id) revalidatePath(`/menus/${m.id}`);
  return { ok: true, message: `'${m.name}' 메뉴가 저장되었습니다.${embedWarning}` };
}

export async function setMenuSoldOut(id: number, soldOut: boolean): Promise<ActionResult> {
  await requireAdmin();
  if (!Number.isInteger(id)) return { ok: false, message: "잘못된 요청입니다." };
  await sql()`UPDATE menus SET is_sold_out = ${soldOut}, updated_at = now() WHERE id = ${id}`;
  revalidatePath("/");
  revalidatePath("/admin/menus");
  return { ok: true, message: soldOut ? "품절 처리했습니다." : "판매를 다시 시작했습니다." };
}

export async function deleteMenu(id: number): Promise<ActionResult> {
  await requireAdmin();
  if (!Number.isInteger(id)) return { ok: false, message: "잘못된 요청입니다." };
  const rows = (await sql()`DELETE FROM menus WHERE id = ${id} RETURNING name, image_url`) as {
    name: string;
    image_url: string | null;
  }[];
  if (!rows[0]) return { ok: false, message: "이미 삭제된 메뉴입니다." };
  await deleteImageIfUnused(rows[0].image_url);
  revalidatePath("/");
  revalidatePath("/admin/menus");
  return { ok: true, message: `'${rows[0].name}' 메뉴를 삭제했습니다.` };
}

/* ============================ 2-1. 카테고리 관리 ============================ */

async function categoryExists(name: string) {
  const rows = await sql()`SELECT 1 FROM menu_categories WHERE name = ${name}`;
  return rows.length > 0;
}

const categoryName = z
  .string()
  .trim()
  .min(1, "카테고리 이름을 입력해 주세요.")
  .max(20, "카테고리 이름은 20자 이내로 입력해 주세요.")
  .refine((v) => v !== "전체", "'전체'는 이미 쓰이는 이름이라 만들 수 없어요.");
const categoryEmoji = z.string().trim().max(16).transform((v) => v || "🍱");

/** 카테고리 이름이 바뀐 메뉴들의 AI 추천 벡터를 새 이름 기준으로 다시 만듦 (실패해도 저장은 유지) */
async function reembedCategory(category: string) {
  const menus = (await sql()`
    SELECT id, name, category, ingredients, tags, allergens, spice_level, shelf_life_days, description
    FROM menus WHERE category = ${category}
  `) as (Parameters<typeof menuEmbeddingText>[0] & { id: number })[];
  await Promise.all(
    menus.map(async (m) => {
      try {
        const vec = `[${(await createEmbedding(menuEmbeddingText(m))).join(",")}]`;
        await sql()`UPDATE menus SET embedding = ${vec}::vector WHERE id = ${m.id}`;
      } catch {
        /* 다음 저장 때 다시 생성 */
      }
    })
  );
}

function revalidateMenus() {
  revalidatePath("/");
  revalidatePath("/admin/menus");
}

export async function addCategory(name: string, emoji: string): Promise<ActionResult> {
  await requireAdmin();
  const n = categoryName.safeParse(name);
  const e = categoryEmoji.safeParse(emoji ?? "");
  if (!n.success) return { ok: false, message: firstError(n.error) };
  if (!e.success) return { ok: false, message: firstError(e.error) };
  const rows = await sql()`
    INSERT INTO menu_categories (name, emoji, sort_order)
    VALUES (${n.data}, ${e.data}, (SELECT COALESCE(max(sort_order), 0) + 10 FROM menu_categories))
    ON CONFLICT (name) DO NOTHING RETURNING id
  `;
  if (!rows[0]) return { ok: false, message: `'${n.data}' 카테고리가 이미 있어요.` };
  revalidateMenus();
  return { ok: true, message: `'${n.data}' 카테고리를 추가했어요.` };
}

/** 이름을 바꾸면 그 카테고리의 메뉴들도 DB 에서 자동으로 함께 바뀝니다 (ON UPDATE CASCADE) */
export async function updateCategory(id: number, name: string, emoji: string): Promise<ActionResult> {
  await requireAdmin();
  if (!Number.isInteger(id)) return { ok: false, message: "잘못된 요청입니다." };
  const n = categoryName.safeParse(name);
  const e = categoryEmoji.safeParse(emoji ?? "");
  if (!n.success) return { ok: false, message: firstError(n.error) };
  if (!e.success) return { ok: false, message: firstError(e.error) };
  let renamed = false;
  try {
    const rows = (await sql()`
      UPDATE menu_categories c SET name = ${n.data}, emoji = ${e.data}
      FROM (SELECT name AS old_name FROM menu_categories WHERE id = ${id}) o
      WHERE c.id = ${id} RETURNING o.old_name
    `) as { old_name: string }[];
    if (!rows[0]) return { ok: false, message: "카테고리를 찾을 수 없어요." };
    renamed = rows[0].old_name !== n.data;
  } catch (err) {
    if ((err as { code?: string }).code === "23505") return { ok: false, message: `'${n.data}' 카테고리가 이미 있어요.` };
    throw err;
  }
  if (renamed) await reembedCategory(n.data);
  revalidateMenus();
  return { ok: true, message: "카테고리를 수정했어요." };
}

/** 순서 바꾸기: direction -1 = 위로, 1 = 아래로 */
export async function moveCategory(id: number, direction: -1 | 1): Promise<ActionResult> {
  await requireAdmin();
  if (!Number.isInteger(id) || (direction !== -1 && direction !== 1)) return { ok: false, message: "잘못된 요청입니다." };
  const list = (await sql()`SELECT id FROM menu_categories ORDER BY sort_order, id`) as { id: number }[];
  const i = list.findIndex((c) => c.id === id);
  const j = i + direction;
  if (i < 0 || j < 0 || j >= list.length) return { ok: true, message: "" };
  [list[i], list[j]] = [list[j], list[i]];
  const ids = list.map((c) => c.id);
  // 한 문장으로 전체 순서를 10, 20, 30 ... 으로 다시 매김
  await sql()`
    UPDATE menu_categories c SET sort_order = o.ord * 10
    FROM unnest(${ids}::int[]) WITH ORDINALITY AS o(id, ord)
    WHERE c.id = o.id
  `;
  revalidateMenus();
  return { ok: true, message: "" };
}

/** 삭제: 메뉴가 남아 있으면 moveTo 카테고리로 옮긴 뒤 삭제 (moveTo 없으면 거부) */
export async function deleteCategory(id: number, moveTo: string | null): Promise<ActionResult> {
  await requireAdmin();
  if (!Number.isInteger(id)) return { ok: false, message: "잘못된 요청입니다." };
  const [cat] = (await sql()`
    SELECT name, (SELECT count(*) FROM menus WHERE category = c.name)::int AS n FROM menu_categories c WHERE id = ${id}
  `) as { name: string; n: number }[];
  if (!cat) return { ok: false, message: "이미 삭제된 카테고리예요." };

  if (cat.n > 0) {
    if (!moveTo || moveTo === cat.name || !(await categoryExists(moveTo))) {
      return { ok: false, message: `'${cat.name}'에 메뉴가 ${cat.n}개 있어요. 옮길 카테고리를 골라 주세요.` };
    }
    // 메뉴 이동 + 카테고리 삭제를 하나의 트랜잭션으로 (중간에 실패하면 둘 다 취소)
    await sql().transaction((tx) => [
      tx`UPDATE menus SET category = ${moveTo}, updated_at = now() WHERE category = ${cat.name}`,
      tx`DELETE FROM menu_categories WHERE id = ${id}`,
    ]);
    await reembedCategory(moveTo);
    revalidateMenus();
    return { ok: true, message: `'${cat.name}' 카테고리를 삭제하고 메뉴 ${cat.n}개를 '${moveTo}'(으)로 옮겼어요.` };
  }

  await sql()`DELETE FROM menu_categories WHERE id = ${id}`;
  revalidateMenus();
  return { ok: true, message: `'${cat.name}' 카테고리를 삭제했어요.` };
}

/** 메뉴 목록에서 카테고리만 빠르게 바꾸기 (AI 추천 벡터도 새 카테고리 기준으로 갱신) */
export async function setMenuCategory(id: number, category: string): Promise<ActionResult> {
  await requireAdmin();
  if (!Number.isInteger(id) || typeof category !== "string") return { ok: false, message: "잘못된 요청입니다." };
  if (!(await categoryExists(category))) return { ok: false, message: "없는 카테고리예요." };
  const [m] = (await sql()`
    UPDATE menus SET category = ${category}, updated_at = now() WHERE id = ${id}
    RETURNING name, category, ingredients, tags, allergens, spice_level, shelf_life_days, description
  `) as Parameters<typeof menuEmbeddingText>[0][];
  if (!m) return { ok: false, message: "메뉴를 찾을 수 없어요." };
  try {
    const vec = `[${(await createEmbedding(menuEmbeddingText(m))).join(",")}]`;
    await sql()`UPDATE menus SET embedding = ${vec}::vector WHERE id = ${id}`;
  } catch {
    /* 벡터 갱신 실패는 치명적이지 않음 — 다음 저장 때 다시 생성 */
  }
  revalidateMenus();
  return { ok: true, message: `'${m.name}'을(를) '${category}'(으)로 옮겼어요.` };
}

/* ============================ 3. 주문 ============================ */

export async function updateOrderStatus(id: number, status: OrderStatus): Promise<ActionResult> {
  await requireAdmin();
  if (!Number.isInteger(id) || !(status in ORDER_STATUSES)) {
    return { ok: false, message: "잘못된 요청입니다." };
  }
  const rows = await sql()`
    UPDATE orders SET status = ${status}, updated_at = now() WHERE id = ${id} RETURNING id
  `;
  if (!rows[0]) return { ok: false, message: "주문을 찾을 수 없습니다." };
  revalidatePath("/admin/orders");
  return { ok: true, message: `배송 상태를 '${ORDER_STATUSES[status]}'(으)로 바꿨습니다.` };
}

/* ============================ 4. 마일리지 ============================ */

/**
 * 승인: 요청 상태 변경 + 회원 잔액 증가를 "한 문장"으로 처리 → 원자적.
 * status = 'pending' 조건 덕분에 버튼을 두 번 눌러도 두 번 적립되지 않습니다.
 */
export async function approveMileage(requestId: number): Promise<ActionResult> {
  await requireAdmin();
  if (!Number.isInteger(requestId)) return { ok: false, message: "잘못된 요청입니다." };
  const rows = (await sql()`
    WITH req AS (
      UPDATE mileage_requests
         SET status = 'approved', processed_at = now()
       WHERE id = ${requestId} AND status = 'pending'
      RETURNING user_id, amount + bonus_amount AS credit
    )
    UPDATE users u
       SET mileage_balance = u.mileage_balance + req.credit, updated_at = now()
      FROM req
     WHERE u.id = req.user_id
    RETURNING u.name, req.credit, u.mileage_balance
  `) as { name: string; credit: number; mileage_balance: number }[];

  if (!rows[0]) return { ok: false, message: "이미 처리된 신청입니다." };
  revalidatePath("/admin/members");
  const r = rows[0];
  return {
    ok: true,
    message: `${r.name}님에게 ${r.credit.toLocaleString()}P 적립 완료 (현재 잔액 ${r.mileage_balance.toLocaleString()}P)`,
  };
}

export async function rejectMileage(requestId: number, memo: string): Promise<ActionResult> {
  await requireAdmin();
  if (!Number.isInteger(requestId)) return { ok: false, message: "잘못된 요청입니다." };
  const rows = await sql()`
    UPDATE mileage_requests
       SET status = 'rejected', processed_at = now(), admin_memo = ${memo.slice(0, 300) || null}
     WHERE id = ${requestId} AND status = 'pending'
    RETURNING id
  `;
  if (!rows[0]) return { ok: false, message: "이미 처리된 신청입니다." };
  revalidatePath("/admin/members");
  return { ok: true, message: "충전 신청을 거절했습니다." };
}

/* ============================ 후기 관리 ============================ */

export async function deleteReviewAdmin(id: number): Promise<ActionResult> {
  await requireAdmin();
  if (!Number.isInteger(id) || id <= 0) return { ok: false, message: "잘못된 요청입니다." };
  const rows = (await sql()`DELETE FROM reviews WHERE id = ${id} RETURNING menu_id::int`) as { menu_id: number }[];
  if (!rows[0]) return { ok: false, message: "이미 삭제된 후기예요." };
  revalidatePath("/");
  revalidatePath(`/menus/${rows[0].menu_id}`);
  revalidatePath("/admin/reviews");
  return { ok: true, message: "후기를 삭제했어요." };
}

/* ============================ 배지·할인 빠른 변경 (메뉴 목록 카드) ============================ */

const BADGES = ["is_new", "is_best", "is_top_seller"] as const;
export type BadgeKey = (typeof BADGES)[number];

export async function setMenuBadge(id: number, badge: BadgeKey, on: boolean): Promise<ActionResult> {
  await requireAdmin();
  if (!Number.isInteger(id) || id <= 0 || !BADGES.includes(badge) || typeof on !== "boolean") {
    return { ok: false, message: "잘못된 요청입니다." };
  }
  // 컬럼 이름은 위 목록에서만 고르므로 SQL 에 사용자 입력이 섞이지 않음
  const rows = (await sql()`
    UPDATE menus SET
      is_new        = CASE WHEN ${badge} = 'is_new'        THEN ${on} ELSE is_new END,
      is_best       = CASE WHEN ${badge} = 'is_best'       THEN ${on} ELSE is_best END,
      is_top_seller = CASE WHEN ${badge} = 'is_top_seller' THEN ${on} ELSE is_top_seller END,
      updated_at = now()
    WHERE id = ${id}
    RETURNING name
  `) as { name: string }[];
  if (!rows[0]) return { ok: false, message: "메뉴를 찾을 수 없습니다." };
  revalidatePath("/");
  revalidatePath(`/menus/${id}`);
  revalidatePath("/admin/menus");
  const label = { is_new: "NEW", is_best: "BEST", is_top_seller: "최다 판매" }[badge];
  return { ok: true, message: `'${rows[0].name}' ${label} 배지를 ${on ? "켰어요" : "껐어요"}.` };
}
