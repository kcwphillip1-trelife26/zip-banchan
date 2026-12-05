"use client";

import Link from "next/link";
import { useActionState, useState, useTransition } from "react";
import { createReviewAction, deleteMyReviewAction, type ReviewResult } from "../../review-actions";

type R = { id: number; rating: number; content: string; created_at: string; name: string; mine: boolean };

const LABELS = ["", "별로예요", "그저 그래요", "괜찮아요", "맛있어요", "최고예요!"];

function Stars({ n, size = "text-base" }: { n: number; size?: string }) {
  return (
    <span className={size} aria-label={`별점 ${n}점`}>
      <span className="text-amber-400">{"★".repeat(n)}</span>
      <span className="text-gray-200">{"★".repeat(5 - n)}</span>
    </span>
  );
}

export default function ReviewSection({
  menuId,
  avg,
  count,
  dist,
  loggedIn,
  reviews,
}: {
  menuId: number;
  avg: number | null;
  count: number;
  dist: number[];
  loggedIn: boolean;
  reviews: R[];
}) {
  const mine = reviews.find((r) => r.mine);
  const [rating, setRating] = useState(0);
  const [hover, setHover] = useState(0);
  const [content, setContent] = useState("");
  const [deleting, startDelete] = useTransition();
  const [delMsg, setDelMsg] = useState<ReviewResult | null>(null);
  const [result, action, saving] = useActionState<ReviewResult | null, FormData>(async (prev, fd) => {
    const r = await createReviewAction(prev, fd);
    if (r.ok) {
      setRating(0);
      setContent("");
    }
    return r;
  }, null);

  const max = Math.max(1, ...dist);

  return (
    <section id="reviews" className="mt-14 scroll-mt-24 space-y-6">
      <h2 className="text-2xl font-extrabold text-ink">
        💬 이웃들의 후기 <span className="text-brand">{count.toLocaleString()}</span>
      </h2>

      {/* 요약 */}
      <div className="grid gap-6 rounded-3xl bg-[#FFFBF5] p-6 sm:grid-cols-[200px_1fr] sm:items-center">
        <div className="text-center">
          <p className="text-5xl font-extrabold text-ink">{avg != null ? avg.toFixed(1) : "-"}</p>
          <Stars n={Math.round(avg ?? 0)} size="text-2xl" />
          <p className="mt-1 text-sm text-sub">후기 {count.toLocaleString()}개</p>
        </div>
        <ul className="space-y-1.5">
          {[5, 4, 3, 2, 1].map((s) => (
            <li key={s} className="flex items-center gap-3 text-sm">
              <span className="w-8 text-sub">{s}점</span>
              <span className="h-2.5 flex-1 overflow-hidden rounded-full bg-white">
                <span className="block h-full rounded-full bg-amber-400" style={{ width: `${(dist[s - 1] / max) * 100}%` }} />
              </span>
              <span className="w-8 text-right text-sub">{dist[s - 1]}</span>
            </li>
          ))}
        </ul>
      </div>

      {/* 작성 */}
      {!loggedIn ? (
        <p className="rounded-2xl border border-dashed border-line p-5 text-center text-sub">
          후기는 회원만 쓸 수 있어요.{" "}
          <Link href={`/login?next=${encodeURIComponent(`/menus/${menuId}#reviews`)}`} className="font-bold text-brand underline">로그인하고 후기 쓰기</Link>
        </p>
      ) : mine ? (
        <p className="rounded-2xl bg-green-50 p-5 text-center text-sm text-green-800">
          이 반찬에 후기를 남겨 주셨어요. 고치고 싶으면 아래 내 후기를 지우고 다시 써 주세요.
        </p>
      ) : (
        <form action={action} className="space-y-3 rounded-3xl border border-line bg-white p-6">
          <input type="hidden" name="menu_id" value={menuId} />
          <input type="hidden" name="rating" value={rating || ""} />
          <p className="font-bold text-ink">이 반찬, 어떠셨어요?</p>
          <div className="flex items-center gap-3">
            <div role="radiogroup" aria-label="별점" className="flex" onMouseLeave={() => setHover(0)}>
              {[1, 2, 3, 4, 5].map((s) => (
                <button
                  key={s}
                  type="button"
                  role="radio"
                  aria-checked={rating === s}
                  aria-label={`${s}점`}
                  onClick={() => setRating(s)}
                  onMouseEnter={() => setHover(s)}
                  className={`px-0.5 text-4xl leading-none transition ${s <= (hover || rating) ? "text-amber-400" : "text-gray-200"}`}
                >
                  ★
                </button>
              ))}
            </div>
            <span className="text-sm font-bold text-sub">{LABELS[hover || rating] || "별점을 눌러 주세요"}</span>
          </div>
          <textarea
            name="content"
            value={content}
            onChange={(e) => setContent(e.target.value)}
            rows={4}
            maxLength={500}
            placeholder="맛, 양, 간은 어땠는지 이웃들에게 알려 주세요. (5자 이상)"
            className="w-full rounded-xl border border-line px-4 py-3 outline-none focus:border-brand"
          />
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs text-sub">{content.length}/500 · 욕설·광고·개인정보가 담긴 후기는 삭제될 수 있어요.</span>
            <button
              disabled={saving || !rating || content.trim().length < 5}
              className="shrink-0 rounded-full bg-brand px-6 py-3 font-bold text-white hover:bg-brand-hover disabled:opacity-40"
            >
              {saving ? "등록 중..." : "후기 등록"}
            </button>
          </div>
          {result && (
            <p role="alert" className={`rounded-xl px-4 py-3 text-sm font-semibold ${result.ok ? "bg-green-50 text-green-700" : "bg-red-50 text-red-600"}`}>
              {result.message}
            </p>
          )}
        </form>
      )}
      {result?.ok && mine && <p className="text-sm font-semibold text-green-700">{result.message}</p>}
      {delMsg && !delMsg.ok && <p role="alert" className="text-sm font-semibold text-red-600">{delMsg.message}</p>}

      {/* 목록 */}
      {reviews.length === 0 ? (
        <p className="py-10 text-center text-sub">아직 후기가 없어요. 첫 후기를 남겨 주세요!</p>
      ) : (
        <ul className="divide-y divide-line">
          {reviews.map((r) => (
            <li key={r.id} className="space-y-1.5 py-5">
              <div className="flex items-center justify-between gap-3">
                <p className="flex items-center gap-2 text-sm">
                  <Stars n={r.rating} />
                  <b className="text-ink">{r.name}</b>
                  {r.mine && <span className="rounded-full bg-brand/10 px-2 py-0.5 text-xs font-bold text-brand">내 후기</span>}
                  <span className="text-sub">{r.created_at}</span>
                </p>
                {r.mine && (
                  <button
                    type="button"
                    disabled={deleting}
                    onClick={() => confirm("내 후기를 삭제할까요?") && startDelete(async () => setDelMsg(await deleteMyReviewAction(r.id)))}
                    className="text-sm text-sub underline hover:text-red-500 disabled:opacity-50"
                  >
                    삭제
                  </button>
                )}
              </div>
              <p className="whitespace-pre-wrap break-words leading-relaxed text-ink">{r.content}</p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
