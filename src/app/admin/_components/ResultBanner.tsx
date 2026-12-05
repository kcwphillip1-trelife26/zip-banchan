"use client";

import type { ActionResult } from "../cms-actions";

export default function ResultBanner({ result }: { result: ActionResult | null }) {
  if (!result) return null;
  return (
    <p
      role="status"
      className={`rounded-lg px-4 py-3 text-sm font-semibold ${
        result.ok ? "bg-green-50 text-green-700" : "bg-red-50 text-red-600"
      }`}
    >
      {result.ok ? "✅ " : "⚠️ "}
      {result.message}
    </p>
  );
}
