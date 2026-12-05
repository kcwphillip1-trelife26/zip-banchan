"use client";

import { useTransition } from "react";
import { deleteReviewAdmin } from "../../cms-actions";

export default function ReviewDeleteButton({ id, menuName }: { id: number; menuName: string }) {
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() => {
        if (!confirm(`'${menuName}' 후기를 삭제할까요?\n삭제하면 되돌릴 수 없어요.`)) return;
        start(async () => {
          const r = await deleteReviewAdmin(id);
          if (!r.ok) alert(r.message);
        });
      }}
      className="shrink-0 rounded-lg border border-red-200 px-4 py-2 text-sm font-bold text-red-500 hover:bg-red-50 disabled:opacity-50"
    >
      {pending ? "삭제 중..." : "🗑 삭제"}
    </button>
  );
}
