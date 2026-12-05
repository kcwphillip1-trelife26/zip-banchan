import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getMenu, getRatingDistribution, getReviews, maskName } from "@/lib/db";
import { SPICE_LABELS } from "@/lib/menu-constants";
import { getCurrentUser } from "@/lib/user-auth";
import { MenuBadges, Price } from "../../_components/MenuBadges";
import { RatingBadge } from "../../_components/MenuBrowser";
import DetailActions from "./DetailActions";
import ReviewSection from "./ReviewSection";

const parseId = (v: string) => (/^\d{1,12}$/.test(v) ? Number(v) : null);

export async function generateMetadata({ params }: PageProps<"/menus/[id]">): Promise<Metadata> {
  const id = parseId((await params).id);
  const m = id ? await getMenu(id) : null;
  return m ? { title: `${m.name} | 집반찬`, description: m.description.slice(0, 120) } : { title: "반찬을 찾을 수 없어요 | 집반찬" };
}

const SPICE_STYLE = ["bg-green-100 text-green-800", "bg-amber-100 text-amber-800", "bg-orange-100 text-orange-800", "bg-red-100 text-red-700"];

export default async function MenuDetailPage({ params }: PageProps<"/menus/[id]">) {
  const id = parseId((await params).id);
  if (!id) notFound();
  const [m, reviews, dist, user] = await Promise.all([getMenu(id), getReviews(id), getRatingDistribution(id), getCurrentUser()]);
  if (!m) notFound();

  const storage = m.storage_tips || `받으신 날 바로 냉장 보관해 주세요. 냉장 ${m.shelf_life_days}일 안에 드시는 게 가장 맛있어요. 깨끗한 젓가락으로 덜어 드시면 더 오래 신선해요.`;
  const cooking = m.cooking_tips || "그대로 드시거나, 따뜻하게 드시고 싶으면 그릇에 덜어 전자레인지에 30초~1분 데워 주세요.";
  const ingredients = m.ingredients.split(",").map((s) => s.trim()).filter(Boolean);

  return (
    <div className="mx-auto max-w-[1100px] px-5 py-8">
      <nav aria-label="현재 위치" className="mb-6 text-sm text-sub">
        <Link href="/" className="hover:text-brand">홈</Link>
        <span className="mx-1.5">›</span>
        <Link href="/#menu" className="hover:text-brand">오늘의 반찬</Link>
        <span className="mx-1.5">›</span>
        <Link href={`/?cat=${encodeURIComponent(m.category)}#menu`} className="hover:text-brand">{m.category}</Link>
      </nav>

      <div className="grid gap-10 lg:grid-cols-2">
        {/* 사진 */}
        <div className="relative aspect-square overflow-hidden rounded-[32px] bg-gradient-to-br from-[#FFE9D2] to-[#FFD3A8] shadow-[0_12px_40px_rgba(160,100,40,0.15)]">
          {m.image_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={m.image_url} alt={m.name} className="h-full w-full object-cover" />
          ) : (
            <div className="flex h-full items-center justify-center text-[140px]">{m.category_emoji}</div>
          )}
          <MenuBadges m={m} size="lg" />
          {m.discount_rate > 0 && !m.is_sold_out && (
            <span className="absolute right-4 top-4 z-[1] rounded-full bg-rose-600 px-4 py-2 text-lg font-extrabold text-white shadow-lg">-{m.discount_rate}%</span>
          )}
          {m.is_sold_out && (
            <div className="absolute inset-0 z-[2] flex items-center justify-center bg-black/55 text-3xl font-extrabold text-white">오늘은 품절이에요</div>
          )}
        </div>

        {/* 기본 정보 + 담기 */}
        <div className="flex flex-col gap-5">
          <div className="space-y-2">
            <p className="text-sm font-bold text-[#B07A45]">{m.category_emoji} {m.category}</p>
            <h1 className="text-3xl font-extrabold leading-tight text-ink sm:text-4xl">{m.name}</h1>
            <a href="#reviews" className="inline-block hover:underline">
              <RatingBadge avg={m.rating_avg} count={m.review_count} className="text-base" />
            </a>
          </div>
          <div className="flex flex-wrap items-end gap-3">
            <Price price={m.price} sale={m.sale_price} rate={m.discount_rate} size="lg" />
            {m.discount_rate > 0 && (
              <span className="mb-1 rounded-full bg-rose-50 px-3 py-1 text-sm font-bold text-rose-600">
                🔥 오늘의 할인 · {(m.price - m.sale_price).toLocaleString()}원 아껴요
              </span>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            <span className={`rounded-full px-3 py-1 text-sm font-bold ${SPICE_STYLE[m.spice_level]}`}>
              {m.spice_level === 0 ? "😊" : "🌶️".repeat(m.spice_level)} {SPICE_LABELS[m.spice_level]}
            </span>
            <span className="rounded-full bg-sky-100 px-3 py-1 text-sm font-bold text-sky-800">❄️ 냉장 {m.shelf_life_days}일 보관 권장</span>
            {m.tags.map((t) => (
              <span key={t} className="rounded-full bg-[#FFF4EC] px-3 py-1 text-sm font-semibold text-[#B07A45]">#{t}</span>
            ))}
          </div>
          {m.description && <p className="leading-relaxed text-sub">{m.description}</p>}

          <DetailActions
            item={{ id: m.id, name: m.name, price: m.sale_price, list_price: m.price, discount_rate: m.discount_rate, image_url: m.image_url }}
            soldOut={m.is_sold_out}
          />
          <p className="text-xs text-sub">🚚 새벽 06:00~09:00 문 앞 배송 · 새벽 배송비 무료</p>
        </div>
      </div>

      {/* 상세 안내 */}
      <section className="mt-14 grid gap-4 md:grid-cols-2">
        <InfoCard icon="🥬" title="주재료">
          {ingredients.length ? (
            <div className="flex flex-wrap gap-1.5">
              {ingredients.map((i) => (
                <span key={i} className="rounded-full bg-gray-bg px-3 py-1 text-sm">{i}</span>
              ))}
            </div>
          ) : (
            <p className="text-sub">재료 정보를 준비하고 있어요.</p>
          )}
        </InfoCard>
        <InfoCard icon="⚠️" title="알레르기 유발 성분" tone={m.allergens.length ? "warn" : "ok"}>
          {m.allergens.length ? (
            <>
              <p className="font-bold text-red-700">{m.allergens.join(", ")}</p>
              <p className="mt-1 text-xs text-sub">같은 주방에서 다른 알레르기 재료도 함께 조리해요. 심한 알레르기가 있으면 주문 전에 문의해 주세요.</p>
            </>
          ) : (
            <p className="text-sub">표시 대상 알레르기 유발 성분이 없어요.</p>
          )}
        </InfoCard>
        <InfoCard icon="🧊" title="보관 팁">
          <p className="whitespace-pre-line leading-relaxed text-ink">{storage}</p>
        </InfoCard>
        <InfoCard icon="🍳" title="데우기·조리 팁">
          <p className="whitespace-pre-line leading-relaxed text-ink">{cooking}</p>
        </InfoCard>
      </section>

      {m.detail_description && (
        <section className="mt-6 rounded-3xl bg-[#FFFBF5] p-7">
          <h2 className="mb-3 text-xl font-extrabold text-ink">📖 이 반찬 이야기</h2>
          <p className="whitespace-pre-line leading-loose text-ink">{m.detail_description}</p>
        </section>
      )}

      <ReviewSection
        menuId={m.id}
        avg={m.rating_avg}
        count={m.review_count}
        dist={dist}
        loggedIn={!!user}
        reviews={reviews.map((r) => ({
          id: r.id,
          rating: r.rating,
          content: r.content,
          created_at: r.created_at,
          name: maskName(r.user_name),
          mine: user?.id === r.user_id,
        }))}
      />
    </div>
  );
}

function InfoCard({ icon, title, tone, children }: { icon: string; title: string; tone?: "warn" | "ok"; children: React.ReactNode }) {
  return (
    <div className={`rounded-3xl border p-6 ${tone === "warn" ? "border-red-100 bg-red-50/40" : "border-line bg-white"}`}>
      <h2 className="mb-3 text-lg font-extrabold text-ink">
        <span className="mr-1.5">{icon}</span>
        {title}
      </h2>
      {children}
    </div>
  );
}
