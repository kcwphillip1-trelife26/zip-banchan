"use server";

/** 반찬 후기 작성·삭제 (로그인 회원만, 본인 후기만 삭제) */
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { sql } from "@/lib/db";
import { hit } from "@/lib/rate-limit";
import { requireUser } from "@/lib/user-auth";

export type ReviewResult = { ok: boolean; message: string };

const reviewSchema = z.object({
  menu_id: z.coerce.number().int().positive(),
  rating: z.coerce.number({ error: "별점을 골라 주세요." }).int().min(1, "별점을 골라 주세요.").max(5),
  content: z
    .string()
    .trim()
    .min(5, "후기는 5자 이상 적어 주세요.")
    .max(500, "후기는 500자까지 적을 수 있어요."),
});

export async function createReviewAction(_prev: ReviewResult | null, fd: FormData): Promise<ReviewResult> {
  const menuId = String(fd.get("menu_id") ?? "");
  const user = await requireUser(`/menus/${/^\d+$/.test(menuId) ? menuId : ""}`);
  if (!hit(`review:${user.id}`, 10, 60 * 60_000)) return { ok: false, message: "후기를 너무 자주 쓰고 있어요. 잠시 후 다시 시도해 주세요." };

  const parsed = reviewSchema.safeParse(Object.fromEntries(fd));
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "입력 내용을 확인해 주세요." };
  const v = parsed.data;

  try {
    const rows = (await sql()`
      INSERT INTO reviews (menu_id, user_id, user_name, rating, content)
      SELECT m.id, ${user.id}, ${user.name}, ${v.rating}, ${v.content} FROM menus m WHERE m.id = ${v.menu_id}
      RETURNING id
    `) as { id: number }[];
    if (!rows[0]) return { ok: false, message: "없는 반찬이에요." };
  } catch (e) {
    if ((e as { code?: string }).code === "23505") {
      return { ok: false, message: "이 반찬에는 이미 후기를 남기셨어요. 고치고 싶으면 기존 후기를 지우고 다시 써 주세요." };
    }
    throw e;
  }

  revalidatePath(`/menus/${v.menu_id}`);
  revalidatePath("/");
  return { ok: true, message: "소중한 후기 고마워요! 💛" };
}

export async function deleteMyReviewAction(reviewId: number): Promise<ReviewResult> {
  const user = await requireUser("/");
  if (!Number.isInteger(reviewId) || reviewId <= 0) return { ok: false, message: "잘못된 요청이에요." };
  // 본인 후기만 지워지도록 user_id 조건을 함께 검사
  const rows = (await sql()`
    DELETE FROM reviews WHERE id = ${reviewId} AND user_id = ${user.id} RETURNING menu_id::int
  `) as { menu_id: number }[];
  if (!rows[0]) return { ok: false, message: "삭제할 수 있는 후기가 아니에요." };
  revalidatePath(`/menus/${rows[0].menu_id}`);
  revalidatePath("/");
  return { ok: true, message: "후기를 삭제했어요." };
}
