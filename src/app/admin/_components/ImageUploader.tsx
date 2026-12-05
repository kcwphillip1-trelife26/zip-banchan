"use client";

import { useRef, useState } from "react";

type Props = {
  name: string; // 폼에 담길 hidden input 이름
  value: string | null;
  onChange: (url: string | null) => void;
  maxSize?: number; // 긴 변 최대 픽셀
  label?: string;
  previewClassName?: string;
};

/** 사진을 브라우저에서 줄인 뒤(webp) 서버에 올리고, 미리보기를 보여줍니다. */
async function shrink(file: File, maxSize: number): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxSize / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const toBlob = (type: string, q?: number) =>
    new Promise<Blob | null>((res) => canvas.toBlob(res, type, q));
  return (await toBlob("image/webp", 0.85)) ?? (await toBlob("image/jpeg", 0.85))!;
}

export default function ImageUploader({
  name,
  value,
  onChange,
  maxSize = 1280,
  label = "사진 선택하기",
  previewClassName = "h-48 w-48",
}: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function handleFile(file: File | undefined) {
    if (!file) return;
    setError("");
    if (!file.type.startsWith("image/")) {
      setError("사진 파일만 올릴 수 있어요.");
      return;
    }
    setBusy(true);
    try {
      const blob = await shrink(file, maxSize);
      const fd = new FormData();
      fd.append("file", blob, "upload");
      const res = await fetch("/api/admin/upload", { method: "POST", body: fd });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "업로드 실패");
      onChange(json.url);
    } catch (e) {
      setError(e instanceof Error ? e.message : "업로드에 실패했어요.");
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  return (
    <div className="flex items-start gap-4">
      <input type="hidden" name={name} value={value ?? ""} />
      <div
        className={`${previewClassName} flex shrink-0 items-center justify-center overflow-hidden rounded-xl border-2 border-dashed border-line bg-gray-bg`}
      >
        {value ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={value} alt="미리보기" className="h-full w-full object-contain" />
        ) : (
          <span className="text-sm text-sub">{busy ? "올리는 중..." : "사진 없음"}</span>
        )}
      </div>
      <div className="flex flex-col gap-2">
        <input
          ref={inputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/heic"
          className="hidden"
          onChange={(e) => handleFile(e.target.files?.[0])}
        />
        <button
          type="button"
          disabled={busy}
          onClick={() => inputRef.current?.click()}
          className="rounded-lg bg-ink px-4 py-2.5 text-sm font-bold text-white hover:bg-black disabled:opacity-50"
        >
          {busy ? "⏳ 올리는 중..." : `📷 ${label}`}
        </button>
        {value && (
          <button
            type="button"
            onClick={() => onChange(null)}
            className="rounded-lg border border-line px-4 py-2 text-sm text-sub hover:border-red-400 hover:text-red-500"
          >
            사진 빼기
          </button>
        )}
        {error && <p className="text-sm text-red-500">{error}</p>}
      </div>
    </div>
  );
}
