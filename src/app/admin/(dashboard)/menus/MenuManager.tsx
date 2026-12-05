"use client";

import { useActionState, useRef, useState, useTransition } from "react";
import type { Menu } from "@/lib/db";
import { SPICE_LABELS, salePrice, type CategoryOption } from "@/lib/menu-constants";
import { deleteMenu, saveMenu, setMenuBadge, setMenuCategory, setMenuSoldOut, type ActionResult, type BadgeKey } from "../../cms-actions";
import { BADGE_STYLE } from "@/app/(shop)/_components/MenuBadges";
import ImageUploader from "../../_components/ImageUploader";
import ResultBanner from "../../_components/ResultBanner";

type FormState = {
  id: number | null;
  name: string;
  category: string;
  price: string;
  ingredients: string;
  allergens: string;
  tags: string;
  spice_level: number;
  shelf_life_days: string;
  description: string;
  detail_description: string;
  storage_tips: string;
  cooking_tips: string;
  image_url: string | null;
  is_sold_out: boolean;
  discount_rate: string;
  is_new: boolean;
  is_best: boolean;
  is_top_seller: boolean;
};

const EMPTY: FormState = {
  id: null,
  name: "",
  category: "",
  price: "",
  ingredients: "",
  allergens: "",
  tags: "",
  spice_level: 0,
  shelf_life_days: "3",
  description: "",
  detail_description: "",
  storage_tips: "",
  cooking_tips: "",
  image_url: null,
  is_sold_out: false,
  discount_rate: "0",
  is_new: false,
  is_best: false,
  is_top_seller: false,
};

const input =
  "w-full rounded-lg border border-line bg-white px-4 py-3 text-[15px] outline-none focus:border-brand focus:ring-2 focus:ring-brand/20";

export default function MenuManager({ menus, categories }: { menus: Menu[]; categories: CategoryOption[] }) {
  const blank: FormState = { ...EMPTY, category: categories[0]?.name ?? "" };
  const [f, setF] = useState<FormState>(blank);
  const [aiBusy, setAiBusy] = useState(false);
  const [aiMsg, setAiMsg] = useState<ActionResult | null>(null);
  const [listMsg, setListMsg] = useState<ActionResult | null>(null);
  const [isPending, startTransition] = useTransition();
  const formTop = useRef<HTMLDivElement>(null);

  const [result, action, saving] = useActionState<ActionResult | null, FormData>(async (prev, fd) => {
    const r = await saveMenu(prev, fd);
    if (r.ok) {
      setF(blank);
      setAiMsg(null);
    }
    return r;
  }, null);

  const set = (k: keyof FormState) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
    setF((p) => ({ ...p, [k]: e.target.value }));

  async function fillWithAI() {
    if (!f.image_url) {
      setAiMsg({ ok: false, message: "먼저 반찬 사진을 올려 주세요." });
      return;
    }
    setAiBusy(true);
    setAiMsg(null);
    try {
      const res = await fetch("/api/ai/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ imageUrl: f.image_url }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error);
      setF((p) => ({
        ...p,
        name: d.name,
        category: d.category,
        ingredients: d.ingredients,
        allergens: d.allergens.join(", "),
        tags: d.tags.join(", "),
        spice_level: d.spice_level,
        shelf_life_days: String(d.shelf_life_days),
        description: d.description,
        detail_description: d.detail_description ?? p.detail_description,
        storage_tips: d.storage_tips ?? p.storage_tips,
        cooking_tips: d.cooking_tips ?? p.cooking_tips,
      }));
      setAiMsg({ ok: true, message: "AI가 내용을 채웠어요. 가격을 입력하고 내용을 확인한 뒤 저장해 주세요." });
    } catch (e) {
      setAiMsg({ ok: false, message: e instanceof Error ? e.message : "AI 분석에 실패했어요." });
    } finally {
      setAiBusy(false);
    }
  }

  function edit(m: Menu) {
    setF({
      id: m.id,
      name: m.name,
      category: m.category,
      price: String(m.price),
      ingredients: m.ingredients,
      allergens: m.allergens.join(", "),
      tags: m.tags.join(", "),
      spice_level: m.spice_level,
      shelf_life_days: String(m.shelf_life_days),
      description: m.description,
      detail_description: m.detail_description,
      storage_tips: m.storage_tips,
      cooking_tips: m.cooking_tips,
      image_url: m.image_url,
      is_sold_out: m.is_sold_out,
      discount_rate: String(m.discount_rate),
      is_new: m.is_new,
      is_best: m.is_best,
      is_top_seller: m.is_top_seller,
    });
    setAiMsg(null);
    formTop.current?.scrollIntoView({ behavior: "smooth" });
  }

  function run(fn: () => Promise<ActionResult>) {
    startTransition(async () => setListMsg(await fn()));
  }

  return (
    <div className="space-y-10">
      {/* ---------------- 등록/수정 폼 ---------------- */}
      <div ref={formTop} className="scroll-mt-32 rounded-2xl bg-white p-6 shadow-card">
        <div className="mb-6 flex items-center justify-between">
          <h2 className="text-xl font-extrabold text-ink">
            {f.id ? `✏️ 메뉴 수정 중: ${f.name}` : "➕ 새 반찬 등록"}
          </h2>
          {f.id && (
            <button type="button" onClick={() => setF(blank)} className="text-sm text-sub underline hover:text-brand">
              수정 취소하고 새로 등록하기
            </button>
          )}
        </div>

        <form action={action} className="grid gap-8 lg:grid-cols-[300px_1fr]">
          <input type="hidden" name="id" value={f.id ?? ""} />

          <div className="space-y-4">
            <p className="font-bold text-ink">① 반찬 사진</p>
            <ImageUploader
              name="image_url"
              value={f.image_url}
              onChange={(url) => setF((p) => ({ ...p, image_url: url }))}
              previewClassName="h-40 w-40"
            />
            <button
              type="button"
              onClick={fillWithAI}
              disabled={aiBusy || !f.image_url}
              className="w-full rounded-xl bg-gradient-to-r from-violet-600 to-brand py-3.5 font-extrabold text-white shadow-md transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {aiBusy ? "🤖 AI가 사진을 보는 중..." : "✨ ② AI로 메뉴 설명 자동 채우기"}
            </button>
            <ResultBanner result={aiMsg} />
          </div>

          <div className="space-y-4">
            <p className="font-bold text-ink">③ 내용 확인 · 수정</p>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block">
                <span className="mb-1 block text-sm font-semibold">메뉴 이름</span>
                <input name="name" value={f.name} onChange={set("name")} className={input} required />
              </label>
              <label className="block">
                <span className="mb-1 block text-sm font-semibold">카테고리</span>
                <select name="category" value={f.category} onChange={set("category")} className={input}>
                  {categories.map((c) => (
                    <option key={c.name} value={c.name}>
                      {c.emoji} {c.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="mb-1 block text-sm font-semibold">가격 (원)</span>
                <input name="price" type="number" min={0} step={100} value={f.price} onChange={set("price")} className={input} placeholder="예: 6900" required />
              </label>
              <label className="block">
                <span className="mb-1 block text-sm font-semibold">냉장 보관일수 (일)</span>
                <input name="shelf_life_days" type="number" min={1} max={365} value={f.shelf_life_days} onChange={set("shelf_life_days")} className={input} required />
              </label>
            </div>

            <div className="grid gap-4 rounded-xl border border-dashed border-rose-300 bg-rose-50/50 p-4 sm:grid-cols-[200px_1fr]">
              <label className="block">
                <span className="mb-1 block text-sm font-semibold">🔥 할인율 (%)</span>
                <input name="discount_rate" type="number" min={0} max={90} step={1} value={f.discount_rate} onChange={set("discount_rate")} className={input} />
                <span className="mt-1 block text-xs text-sub">0 = 할인 없음 · 할인 중인 반찬은 &apos;오늘의 할인&apos;에 모여요</span>
              </label>
              <div className="flex flex-col justify-center rounded-lg bg-white px-4 py-3">
                <span className="text-xs text-sub">손님에게 보이는 가격</span>
                {Number(f.discount_rate) > 0 && Number(f.price) > 0 ? (
                  <p className="flex flex-wrap items-baseline gap-2">
                    <span className="text-sm text-gray-400 line-through">{Number(f.price).toLocaleString()}원</span>
                    <b className="text-lg text-rose-600">{Number(f.discount_rate)}%</b>
                    <b className="text-lg text-ink">{salePrice(Number(f.price), Number(f.discount_rate)).toLocaleString()}원</b>
                  </p>
                ) : (
                  <b className="text-lg text-ink">{Number(f.price || 0).toLocaleString()}원</b>
                )}
              </div>
            </div>

            <div>
              <span className="mb-1 block text-sm font-semibold">배지 표시 <span className="font-normal text-sub">(사진 왼쪽 위)</span></span>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    ["is_new", "NEW", "새로 나온 반찬"],
                    ["is_best", "BEST", "가게 추천 베스트"],
                    ["is_top_seller", "최다 판매", "판매 순위와 상관없이 표시"],
                  ] as const
                ).map(([k, label, desc]) => (
                  <label key={k} className={`flex cursor-pointer flex-col items-center gap-1 rounded-lg border px-2 py-3 text-center ${f[k] ? "border-brand bg-brand/5" : "border-line"}`}>
                    <input type="checkbox" name={k} checked={f[k]} onChange={(e) => setF((p) => ({ ...p, [k]: e.target.checked }))} className="sr-only" />
                    <span className={`rounded-md px-2 py-0.5 text-xs font-extrabold ${f[k] ? BADGE_STYLE[k] : "bg-gray-200 text-gray-500"}`}>{label}</span>
                    <span className="text-[11px] text-sub">{f[k] ? "✓ 켜짐" : desc}</span>
                  </label>
                ))}
              </div>
              <p className="mt-1 text-xs text-sub">&apos;최다 판매&apos;는 체크하지 않아도 실제 판매량 상위 메뉴에 자동으로 붙어요 (개수는 [가게 디자인] 탭에서 설정).</p>
            </div>

            <div>
              <span className="mb-1 block text-sm font-semibold">맵기</span>
              <input type="hidden" name="spice_level" value={f.spice_level} />
              <div className="grid grid-cols-4 gap-2">
                {SPICE_LABELS.map((label, i) => (
                  <button
                    key={label}
                    type="button"
                    onClick={() => setF((p) => ({ ...p, spice_level: i }))}
                    className={`rounded-lg border py-2.5 text-sm font-semibold transition ${
                      f.spice_level === i ? "border-brand bg-brand text-white" : "border-line hover:border-brand"
                    }`}
                  >
                    {"🌶️".repeat(i) || "😊"} {label}
                  </button>
                ))}
              </div>
            </div>

            <label className="block">
              <span className="mb-1 block text-sm font-semibold">주재료 (쉼표로 구분)</span>
              <input name="ingredients" value={f.ingredients} onChange={set("ingredients")} className={input} placeholder="소고기, 메추리알, 간장" />
            </label>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block">
                <span className="mb-1 block text-sm font-semibold">알레르기 성분 (쉼표로 구분)</span>
                <input name="allergens" value={f.allergens} onChange={set("allergens")} className={input} placeholder="대두, 밀, 쇠고기" />
              </label>
              <label className="block">
                <span className="mb-1 block text-sm font-semibold">추천 태그 (쉼표로 구분)</span>
                <input name="tags" value={f.tags} onChange={set("tags")} className={input} placeholder="아이반찬, 도시락" />
              </label>
            </div>
            <label className="block">
              <span className="mb-1 block text-sm font-semibold">메뉴 설명 <span className="font-normal text-sub">(메인 화면 카드에 2줄로 보여요)</span></span>
              <textarea name="description" value={f.description} onChange={set("description")} rows={3} className={input} />
            </label>

            <fieldset className="space-y-4 rounded-xl border border-dashed border-brand/40 bg-[#FFFBF5] p-4">
              <legend className="px-1 text-sm font-bold text-brand">📄 반찬 상세 페이지에만 보이는 내용</legend>
              <label className="block">
                <span className="mb-1 block text-sm font-semibold">상세 설명 (맛·식감·만드는 방식)</span>
                <textarea name="detail_description" value={f.detail_description} onChange={set("detail_description")} rows={5} maxLength={5000} className={input} placeholder="비워 두면 위 '메뉴 설명'이 보여요" />
              </label>
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block">
                  <span className="mb-1 block text-sm font-semibold">🧊 보관 팁</span>
                  <textarea name="storage_tips" value={f.storage_tips} onChange={set("storage_tips")} rows={3} maxLength={1000} className={input} placeholder="예: 받으신 날 바로 냉장 보관, 깨끗한 젓가락으로 덜어 드세요." />
                </label>
                <label className="block">
                  <span className="mb-1 block text-sm font-semibold">🍳 데우기·조리 팁</span>
                  <textarea name="cooking_tips" value={f.cooking_tips} onChange={set("cooking_tips")} rows={3} maxLength={1000} className={input} placeholder="예: 전자레인지 1분, 냄비에 데우면 더 맛있어요." />
                </label>
              </div>
            </fieldset>
            <label className="flex items-center gap-2 font-semibold">
              <input
                type="checkbox"
                name="is_sold_out"
                checked={f.is_sold_out}
                onChange={(e) => setF((p) => ({ ...p, is_sold_out: e.target.checked }))}
                className="h-5 w-5 accent-brand"
              />
              품절로 표시하기
            </label>

            <ResultBanner result={result} />
            <button
              type="submit"
              disabled={saving}
              className="w-full rounded-xl bg-brand py-4 text-lg font-extrabold text-white shadow-lg hover:bg-brand-hover disabled:opacity-60"
            >
              {saving ? "저장 중... (AI 추천 정보도 함께 만드는 중)" : f.id ? "💾 수정 내용 저장하기" : "💾 ④ 메뉴 저장하기"}
            </button>
          </div>
        </form>
      </div>

      {/* ---------------- 등록된 메뉴 목록 ---------------- */}
      <section>
        <div className="mb-4 flex items-end justify-between">
          <h2 className="text-xl font-extrabold text-ink">📋 등록된 메뉴 ({menus.length}개)</h2>
          {isPending && <span className="text-sm text-sub">처리 중...</span>}
        </div>
        <div className="mb-4">
          <ResultBanner result={listMsg} />
        </div>

        {menus.length === 0 ? (
          <p className="rounded-2xl bg-white py-12 text-center text-sub shadow-card">아직 등록된 메뉴가 없어요. 위에서 첫 반찬을 등록해 보세요!</p>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {menus.map((m) => (
              <article key={m.id} className={`overflow-hidden rounded-2xl bg-white shadow-card ${m.is_sold_out ? "opacity-70" : ""}`}>
                <div className="relative h-40 bg-gray-bg">
                  {m.image_url && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={m.image_url} alt={m.name} className="h-full w-full object-cover" />
                  )}
                  <span className="absolute left-2 top-2 rounded-full bg-white/90 px-2 py-0.5 text-xs font-bold text-ink">{m.category}</span>
                  {m.is_sold_out && (
                    <span className="absolute right-2 top-2 rounded-full bg-red-500 px-2 py-0.5 text-xs font-bold text-white">품절</span>
                  )}
                </div>
                <div className="space-y-2 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-bold text-ink">{m.name}</p>
                    <p className="shrink-0 text-right font-extrabold text-brand">
                      {m.discount_rate > 0 && (
                        <span className="block text-xs font-normal text-gray-400 line-through">{m.price.toLocaleString()}원</span>
                      )}
                      {m.discount_rate > 0 && <span className="mr-1 text-rose-600">{m.discount_rate}%</span>}
                      {m.sale_price.toLocaleString()}원
                    </p>
                  </div>
                  <p className="text-xs text-sub">
                    {SPICE_LABELS[m.spice_level]} · 보관 {m.shelf_life_days}일 · {m.has_embedding ? "🤖 AI추천 준비됨" : "⚠️ AI추천 정보 없음"}
                  </p>
                  <p className="flex items-center justify-between text-xs">
                    <a href={`/admin/reviews?menu=${m.id}`} className="font-semibold text-amber-600 hover:underline">
                      {m.review_count > 0 ? `★ ${m.rating_avg?.toFixed(1)} · 후기 ${m.review_count}개 관리` : "후기 없음"}
                    </a>
                    <a href={`/menus/${m.id}`} target="_blank" rel="noopener" className="text-sub hover:text-brand">상세 페이지 ↗</a>
                  </p>
                  <p className="text-xs text-sub">
                    📈 누적 판매 <b className="text-ink">{m.sold_qty.toLocaleString()}개</b>
                    {m.sales_rank != null && <> · 판매 {m.sales_rank}위</>}
                    {m.top_seller_auto && <b className="ml-1 text-rose-600">(최다 판매 자동 표시 중)</b>}
                  </p>
                  <div className="flex gap-1.5" aria-label="배지 켜고 끄기">
                    {(
                      [
                        ["is_new", "NEW"],
                        ["is_best", "BEST"],
                        ["is_top_seller", "최다 판매"],
                      ] as [BadgeKey, string][]
                    ).map(([k, label]) => (
                      <button
                        key={k}
                        type="button"
                        disabled={isPending}
                        aria-pressed={m[k]}
                        onClick={() => run(() => setMenuBadge(m.id, k, !m[k]))}
                        title={m[k] ? `${label} 끄기` : `${label} 켜기`}
                        className={`flex-1 rounded-md py-1 text-xs font-extrabold transition ${m[k] ? BADGE_STYLE[k] : "bg-gray-100 text-gray-400 hover:bg-gray-200"}`}
                      >
                        {m[k] ? "✓ " : ""}
                        {label}
                      </button>
                    ))}
                  </div>
                  <label className="flex items-center gap-2 text-xs text-sub">
                    카테고리
                    <select
                      value={m.category}
                      disabled={isPending}
                      onChange={(e) => run(() => setMenuCategory(m.id, e.target.value))}
                      className="flex-1 rounded-lg border border-line bg-white px-2 py-1.5 text-sm font-semibold text-ink"
                    >
                      {categories.map((c) => (
                        <option key={c.name} value={c.name}>
                          {c.emoji} {c.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <div className="grid grid-cols-3 gap-2 pt-1">
                    <button onClick={() => edit(m)} className="rounded-lg border border-line py-2 text-sm font-semibold hover:border-brand hover:text-brand">
                      수정
                    </button>
                    <button
                      onClick={() => run(() => setMenuSoldOut(m.id, !m.is_sold_out))}
                      disabled={isPending}
                      className={`rounded-lg py-2 text-sm font-semibold ${m.is_sold_out ? "bg-green-600 text-white" : "bg-gray-700 text-white"}`}
                    >
                      {m.is_sold_out ? "판매 재개" : "품절 처리"}
                    </button>
                    <button
                      onClick={() => confirm(`'${m.name}' 메뉴를 삭제할까요?\n삭제하면 되돌릴 수 없어요.`) && run(() => deleteMenu(m.id))}
                      disabled={isPending}
                      className="rounded-lg border border-red-200 py-2 text-sm font-semibold text-red-500 hover:bg-red-50"
                    >
                      삭제
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
