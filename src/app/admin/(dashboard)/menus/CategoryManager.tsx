"use client";

import { useState, useTransition } from "react";
import type { Category } from "@/lib/db";
import { addCategory, deleteCategory, moveCategory, updateCategory, type ActionResult } from "../../cms-actions";
import ResultBanner from "../../_components/ResultBanner";

const input = "rounded-lg border border-line bg-white px-3 py-2 outline-none focus:border-brand";

function Row({
  c,
  index,
  total,
  others,
  run,
  busy,
}: {
  c: Category;
  index: number;
  total: number;
  others: Category[];
  run: (fn: () => Promise<ActionResult>) => void;
  busy: boolean;
}) {
  const [name, setName] = useState(c.name);
  const [emoji, setEmoji] = useState(c.emoji);
  const [deleting, setDeleting] = useState(false);
  const [moveTo, setMoveTo] = useState(others[0]?.name ?? "");
  const changed = name !== c.name || emoji !== c.emoji;

  return (
    <li className="space-y-2 py-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex flex-col">
          <button disabled={busy || index === 0} onClick={() => run(() => moveCategory(c.id, -1))} className="px-2 text-xs text-sub hover:text-brand disabled:opacity-20" aria-label="위로">▲</button>
          <button disabled={busy || index === total - 1} onClick={() => run(() => moveCategory(c.id, 1))} className="px-2 text-xs text-sub hover:text-brand disabled:opacity-20" aria-label="아래로">▼</button>
        </div>
        <input value={emoji} onChange={(e) => setEmoji(e.target.value)} className={`${input} w-16 text-center text-lg`} aria-label="이모지" maxLength={16} />
        <input value={name} onChange={(e) => setName(e.target.value)} className={`${input} min-w-0 flex-1 font-semibold`} aria-label="카테고리 이름" maxLength={20} />
        <span className="w-16 text-center text-xs text-sub">메뉴 {c.menu_count}개</span>
        <button
          disabled={busy || !changed}
          onClick={() => run(() => updateCategory(c.id, name, emoji))}
          className="rounded-lg bg-ink px-3 py-2 text-sm font-bold text-white disabled:opacity-30"
        >
          저장
        </button>
        <button
          disabled={busy}
          onClick={() => {
            if (c.menu_count > 0) setDeleting((d) => !d);
            else if (confirm(`'${c.name}' 카테고리를 삭제할까요?`)) run(() => deleteCategory(c.id, null));
          }}
          className="rounded-lg border border-red-200 px-3 py-2 text-sm font-bold text-red-500 hover:bg-red-50"
        >
          삭제
        </button>
      </div>

      {deleting && (
        <div className="ml-10 flex flex-wrap items-center gap-2 rounded-xl bg-red-50 p-3 text-sm">
          <span>
            메뉴 <b>{c.menu_count}개</b>를 어디로 옮길까요?
          </span>
          <select value={moveTo} onChange={(e) => setMoveTo(e.target.value)} className={input}>
            {others.map((o) => (
              <option key={o.id} value={o.name}>
                {o.emoji} {o.name}
              </option>
            ))}
          </select>
          <button
            disabled={busy || !moveTo}
            onClick={() => run(() => deleteCategory(c.id, moveTo))}
            className="rounded-lg bg-red-500 px-3 py-2 font-bold text-white disabled:opacity-40"
          >
            옮기고 삭제
          </button>
          <button onClick={() => setDeleting(false)} className="text-sub underline">취소</button>
        </div>
      )}
    </li>
  );
}

export default function CategoryManager({ categories }: { categories: Category[] }) {
  const [busy, start] = useTransition();
  const [msg, setMsg] = useState<ActionResult | null>(null);
  const [newName, setNewName] = useState("");
  const [newEmoji, setNewEmoji] = useState("🍱");

  const run = (fn: () => Promise<ActionResult>) =>
    start(async () => {
      const r = await fn();
      setMsg(r.message ? r : null);
    });

  return (
    <section className="rounded-2xl bg-white p-6 shadow-card">
      <div className="mb-4">
        <h2 className="text-xl font-extrabold text-ink">🗂️ 반찬 카테고리 관리</h2>
        <p className="mt-1 text-sm text-sub">
          홈페이지 &apos;오늘의 반찬&apos; 아래 탭에 이 순서대로 보여요. 이름을 바꾸면 그 카테고리의 메뉴들도 자동으로 함께 바뀌어요.
        </p>
      </div>

      <ul className="divide-y divide-line">
        {categories.map((c, i) => (
          // key 에 이름·이모지를 넣어 저장 후 서버 값으로 입력칸이 새로 맞춰지게 함
          <Row
            key={`${c.id}-${c.name}-${c.emoji}`}
            c={c}
            index={i}
            total={categories.length}
            others={categories.filter((o) => o.id !== c.id)}
            run={run}
            busy={busy}
          />
        ))}
      </ul>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          run(async () => {
            const r = await addCategory(newName, newEmoji);
            if (r.ok) {
              setNewName("");
              setNewEmoji("🍱");
            }
            return r;
          });
        }}
        className="mt-4 flex flex-wrap items-center gap-2 rounded-xl bg-gray-bg p-3"
      >
        <span className="text-sm font-bold text-ink">➕ 새 카테고리</span>
        <input value={newEmoji} onChange={(e) => setNewEmoji(e.target.value)} className={`${input} w-16 text-center text-lg`} aria-label="새 카테고리 이모지" maxLength={16} />
        <input value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="예) 반찬 도시락" className={`${input} min-w-0 flex-1`} maxLength={20} />
        <button disabled={busy || !newName.trim()} className="rounded-lg bg-brand px-4 py-2 font-bold text-white disabled:opacity-40">추가</button>
      </form>

      <div className="mt-3">
        <ResultBanner result={msg} />
      </div>
    </section>
  );
}
