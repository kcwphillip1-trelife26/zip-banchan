import Link from "next/link";
import { connection } from "next/server";
import { getCategories, getMenus, getSiteSettings } from "@/lib/db";
import { fillMileageTemplate } from "@/lib/menu-constants";
import AreaChecker from "./_components/AreaChecker";
import MenuBrowser from "./_components/MenuBrowser";

const DEFAULT_HERO =
  "https://images.unsplash.com/photo-1590301157890-4810ed352733?auto=format&fit=crop&w=1600&q=80";

export default async function HomePage({ searchParams }: PageProps<"/">) {
  await connection();
  const [s, menus, categories, sp] = await Promise.all([getSiteSettings(), getMenus(), getCategories(), searchParams]);
  const rate = Number(s.mileage_bonus_rate);
  const overlay = s.hero_overlay_opacity / 100;
  const initialCat = typeof sp.cat === "string" ? sp.cat : "전체";

  return (
    <div className="space-y-12">
      {sp.welcome && (
        <p className="mx-auto mt-6 max-w-[1100px] rounded-2xl bg-green-50 px-5 py-4 font-bold text-green-800">
          🎉 가입을 환영해요! 마이페이지에서 마일리지를 충전하면 {rate}% 더 드려요.
        </p>
      )}

      {/* 메인 히어로 — 배경 사진·오버레이·문구·버튼 모두 관리자 편집 */}
      <section
        className="flex min-h-[420px] items-center bg-cover bg-center"
        style={{
          backgroundImage: `linear-gradient(90deg, rgba(40,20,5,${overlay}), rgba(40,20,5,${overlay * 0.4})), url('${s.hero_image_url ?? DEFAULT_HERO}')`,
        }}
      >
        <div className="mx-auto w-full max-w-[1100px] px-5 text-white">
          {s.hero_badge_text && (
            <span className="inline-block rounded-full bg-brand px-3 py-1 text-xs font-bold tracking-wider">{s.hero_badge_text}</span>
          )}
          <h1 className="mt-4 max-w-2xl whitespace-pre-line text-4xl font-extrabold leading-tight md:text-5xl">{s.hero_title}</h1>
          {s.hero_subtitle && <p className="mt-4 max-w-2xl whitespace-pre-line text-lg text-white/90">{s.hero_subtitle}</p>}
          <a href="#menu" className="mt-7 inline-block rounded-full bg-white px-7 py-3.5 font-extrabold text-brand shadow-lg hover:bg-[#FFF4EC]">
            {s.hero_button_text}
          </a>
        </div>
      </section>

      {/* 마일리지 충전 혜택 배너 — 문구의 {적립률} 이 관리자 설정값으로 자동 치환 */}
      {rate > 0 && s.mileage_banner_title && (
        <section className="mx-auto max-w-[1100px] px-5">
          <Link
            href="/mypage#charge"
            className="flex flex-col gap-3 rounded-3xl bg-gradient-to-r from-[#FF8A3D] to-[#FF6F0F] p-7 text-white shadow-[0_10px_30px_rgba(255,111,15,0.3)] transition hover:brightness-105 md:flex-row md:items-center md:justify-between"
          >
            <div>
              {s.mileage_banner_label && <p className="text-sm font-bold text-white/90">{s.mileage_banner_label}</p>}
              <p className="mt-1 text-2xl font-extrabold">{fillMileageTemplate(s.mileage_banner_title, rate)}</p>
              {s.mileage_banner_desc && <p className="mt-1 text-sm text-white/90">{fillMileageTemplate(s.mileage_banner_desc, rate)}</p>}
            </div>
            <span className="shrink-0 rounded-full bg-white/20 px-5 py-3 font-extrabold">충전하러 가기 →</span>
          </Link>
        </section>
      )}

      <MenuBrowser
        key={initialCat}
        // 카드에 필요한 값만 보냄 (상세 설명·팁은 상세 페이지에서)
        menus={menus.map((m) => ({
          id: m.id, name: m.name, category: m.category, price: m.price, ingredients: m.ingredients,
          allergens: m.allergens, tags: m.tags, spice_level: m.spice_level, shelf_life_days: m.shelf_life_days,
          description: m.description, image_url: m.image_url, is_sold_out: m.is_sold_out,
          rating_avg: m.rating_avg, review_count: m.review_count,
          discount_rate: m.discount_rate, sale_price: m.sale_price, is_new: m.is_new, is_best: m.is_best, top_seller: m.top_seller,
        }))}
        categories={categories.map((c) => ({ name: c.name, emoji: c.emoji }))}
        initialCat={initialCat}
        title={s.menu_section_title}
        subtitle={s.menu_section_subtitle}
        deal={{
          enabled: s.deal_banner_enabled,
          title: s.deal_banner_title,
          subtitle: s.deal_banner_subtitle,
          button: s.deal_banner_button_text,
        }}
      />

      <AreaChecker title={s.area_section_title} desc={s.area_section_desc} />
    </div>
  );
}
