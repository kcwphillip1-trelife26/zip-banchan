import { getAdminReviews, getMenus } from "@/lib/db";
import ReviewDeleteButton from "./ReviewDeleteButton";

export default async function ReviewsTab({ searchParams }: PageProps<"/admin/reviews">) {
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim().slice(0, 50) : "";
  const maxRating = typeof sp.max === "string" && /^[1-5]$/.test(sp.max) ? Number(sp.max) : null;
  const menuId = typeof sp.menu === "string" && /^\d{1,12}$/.test(sp.menu) ? Number(sp.menu) : null;
  const [reviews, menus] = await Promise.all([getAdminReviews({ q, maxRating, menuId }), getMenus()]);
  const rated = menus.filter((m) => m.review_count > 0);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-ink">⭐ 반찬 후기 관리</h1>
        <p className="mt-1 text-sub">욕설·광고·개인정보가 담긴 부적절한 후기는 [삭제]를 누르면 손님 화면에서 바로 사라지고 평균 별점도 다시 계산돼요.</p>
      </div>

      <form className="flex flex-wrap items-end gap-3 rounded-2xl bg-white p-5 shadow-card">
        <label className="flex-1">
          <span className="mb-1 block text-sm font-semibold">검색 (후기 내용·작성자·반찬 이름)</span>
          <input name="q" defaultValue={q} className="w-full rounded-lg border border-line px-4 py-2.5" placeholder="예: 광고, 짜요" />
        </label>
        <label>
          <span className="mb-1 block text-sm font-semibold">반찬</span>
          <select name="menu" defaultValue={menuId ?? ""} className="rounded-lg border border-line px-3 py-2.5">
            <option value="">전체 반찬</option>
            {menus.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name} ({m.review_count})
              </option>
            ))}
          </select>
        </label>
        <label>
          <span className="mb-1 block text-sm font-semibold">별점</span>
          <select name="max" defaultValue={maxRating ?? ""} className="rounded-lg border border-line px-3 py-2.5">
            <option value="">전체</option>
            <option value="2">★2 이하 (불만 후기)</option>
            <option value="3">★3 이하</option>
          </select>
        </label>
        <button className="rounded-lg bg-brand px-5 py-2.5 font-bold text-white">찾기</button>
        {(q || maxRating || menuId) && (
          <a href="/admin/reviews" className="rounded-lg border border-line px-4 py-2.5 font-bold text-sub">초기화</a>
        )}
      </form>

      {rated.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {rated
            .sort((a, b) => b.review_count - a.review_count)
            .slice(0, 12)
            .map((m) => (
              <a key={m.id} href={`/admin/reviews?menu=${m.id}`} className="rounded-full bg-white px-3 py-1.5 text-sm shadow-card hover:text-brand">
                {m.name} <b className="text-amber-500">★{m.rating_avg?.toFixed(1)}</b> <span className="text-sub">({m.review_count})</span>
              </a>
            ))}
        </div>
      )}

      {reviews.length === 0 ? (
        <p className="rounded-2xl bg-white py-16 text-center text-sub shadow-card">조건에 맞는 후기가 없어요.</p>
      ) : (
        <ul className="space-y-3">
          {reviews.map((r) => (
            <li key={r.id} className={`flex flex-wrap items-start justify-between gap-4 rounded-2xl bg-white p-5 shadow-card ${r.rating <= 2 ? "border-l-4 border-red-300" : ""}`}>
              <div className="min-w-0 flex-1 space-y-1">
                <p className="text-sm text-sub">
                  <a href={`/menus/${r.menu_id}`} target="_blank" rel="noopener" className="font-bold text-ink hover:text-brand">{r.menu_name} ↗</a>
                  {" · "}
                  {r.user_name} ({r.user_login_id}) · {r.created_at}
                </p>
                <p className="text-amber-500" aria-label={`별점 ${r.rating}점`}>
                  {"★".repeat(r.rating)}
                  <span className="text-gray-300">{"★".repeat(5 - r.rating)}</span>
                </p>
                <p className="whitespace-pre-wrap break-words text-[15px] text-ink">{r.content}</p>
              </div>
              <ReviewDeleteButton id={r.id} menuName={r.menu_name} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
