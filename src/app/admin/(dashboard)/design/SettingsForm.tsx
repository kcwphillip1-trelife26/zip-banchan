"use client";

import { useActionState, useState } from "react";
import type { SiteSettings } from "@/lib/db";
import { fillMileageTemplate } from "@/lib/menu-constants";
import { saveSiteSettings, type ActionResult } from "../../cms-actions";
import ImageUploader from "../../_components/ImageUploader";
import ResultBanner from "../../_components/ResultBanner";

const input =
  "w-full rounded-lg border border-line bg-white px-4 py-3 text-[15px] outline-none focus:border-brand focus:ring-2 focus:ring-brand/20";

const BANKS = ["농협", "국민", "신한", "우리", "하나", "기업", "카카오뱅크", "토스뱅크", "케이뱅크", "새마을금고", "우체국", "SC제일", "부산", "대구"];

const SECTIONS = [
  { id: "basic", label: "🏷️ 가게 기본" },
  { id: "hero", label: "🖼️ 메인 배경" },
  { id: "deal", label: "🔥 오늘의 할인" },
  { id: "texts", label: "📝 섹션 문구" },
  { id: "delivery", label: "⏰ 주문·배송" },
  { id: "bank", label: "🏦 입금 계좌" },
  { id: "footer", label: "🏠 하단 정보" },
];

function Field({ label, hint, children }: { label: string; hint?: React.ReactNode; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block font-bold text-ink">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-sub">{hint}</span>}
    </label>
  );
}

function Card({ id, title, desc, children }: { id: string; title: string; desc?: string; children: React.ReactNode }) {
  return (
    <section id={id} className="scroll-mt-40 space-y-5 rounded-2xl bg-white p-6 shadow-card">
      <div>
        <h2 className="text-lg font-extrabold text-ink">{title}</h2>
        {desc && <p className="mt-0.5 text-sm text-sub">{desc}</p>}
      </div>
      {children}
    </section>
  );
}

type V = Omit<SiteSettings, "mileage_bonus_rate" | "hero_overlay_opacity" | "top_seller_count" | "scheduled_delivery_fee" | "express_delivery_fee"> & {
  mileage_bonus_rate: string;
  hero_overlay_opacity: string;
  top_seller_count: string;
  scheduled_delivery_fee: string;
  express_delivery_fee: string;
};

export default function SettingsForm({ initial }: { initial: SiteSettings }) {
  const [result, action, pending] = useActionState<ActionResult | null, FormData>(saveSiteSettings, null);
  const [v, setV] = useState<V>({
    ...initial,
    mileage_bonus_rate: String(Number(initial.mileage_bonus_rate)),
    hero_overlay_opacity: String(initial.hero_overlay_opacity),
    top_seller_count: String(initial.top_seller_count),
    scheduled_delivery_fee: String(initial.scheduled_delivery_fee),
    express_delivery_fee: String(initial.express_delivery_fee),
  });
  const set = (k: keyof V) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
    setV((p) => ({ ...p, [k]: e.target.value }));
  const setImg = (k: "logo_image_url" | "hero_image_url") => (url: string | null) =>
    setV((p) => ({ ...p, [k]: url }));
  const rate = Number(v.mileage_bonus_rate) || 0;
  const overlay = Number(v.hero_overlay_opacity) / 100;

  return (
    <form action={action} className="grid gap-8 lg:grid-cols-[1fr_380px]">
      <div className="space-y-6">
        {/* 섹션 바로가기 */}
        <nav className="sticky top-[132px] z-10 flex gap-1.5 overflow-x-auto rounded-2xl bg-white/95 p-2 shadow-card backdrop-blur">
          {SECTIONS.map((s) => (
            <a key={s.id} href={`#${s.id}`} className="shrink-0 rounded-lg px-3 py-2 text-sm font-bold text-sub hover:bg-[#FFF4EC] hover:text-brand">
              {s.label}
            </a>
          ))}
        </nav>

        <Card id="basic" title="🏷️ 가게 마크·이름·띠배너">
          <Field label="가게 마크(로고)" hint="정사각형 또는 가로로 긴 PNG 사진을 추천해요. 없으면 🍱 아이콘이 보여요.">
            <ImageUploader name="logo_image_url" value={v.logo_image_url} onChange={setImg("logo_image_url")} maxSize={600} label="로고 사진 올리기" previewClassName="h-28 w-28" />
          </Field>
          <Field label="가게 이름">
            <input name="store_name" value={v.store_name} onChange={set("store_name")} className={input} required />
          </Field>
          <Field label="상단 띠배너 공지 문구" hint="홈페이지 맨 위 검은 띠에 표시돼요. 비워두면 띠배너가 숨겨져요.">
            <input name="top_banner_notice" value={v.top_banner_notice} onChange={set("top_banner_notice")} className={input} />
          </Field>
        </Card>

        <Card id="hero" title="🖼️ 메인 배경 ('오늘의 반찬 보러가기' 영역)" desc="홈페이지에 들어오면 가장 먼저 보이는 큰 사진과 문구예요.">
          <Field label="배경 사진" hint="가로로 긴 사진(1600px 이상)을 추천해요. 없으면 기본 반찬 사진이 보여요.">
            <ImageUploader name="hero_image_url" value={v.hero_image_url} onChange={setImg("hero_image_url")} maxSize={1920} label="배경 사진 올리기" previewClassName="h-28 w-48" />
          </Field>
          <Field label={`사진 어둡게 하기: ${v.hero_overlay_opacity}%`} hint="글씨가 잘 안 보이면 숫자를 올려 주세요.">
            <input type="range" name="hero_overlay_opacity" min={0} max={90} step={5} value={v.hero_overlay_opacity} onChange={set("hero_overlay_opacity")} className="w-full accent-brand" />
          </Field>
          <Field label="작은 꼬리표 문구" hint="제목 위 주황색 작은 글씨예요. 비워두면 숨겨져요.">
            <input name="hero_badge_text" value={v.hero_badge_text} onChange={set("hero_badge_text")} className={input} />
          </Field>
          <Field label="메인 제목" hint="Enter 로 줄을 바꿀 수 있어요.">
            <textarea name="hero_title" value={v.hero_title} onChange={set("hero_title")} rows={2} className={input} required />
          </Field>
          <Field label="서브 문구">
            <textarea name="hero_subtitle" value={v.hero_subtitle} onChange={set("hero_subtitle")} rows={2} className={input} />
          </Field>
          <Field label="버튼 문구">
            <input name="hero_button_text" value={v.hero_button_text} onChange={set("hero_button_text")} className={input} required />
          </Field>
        </Card>

        <Card id="deal" title="🔥 오늘의 할인 배너 · 최다 판매 배지" desc="할인율이 0%보다 큰 반찬이 있을 때 '오늘의 반찬' 위에 빨간 배너로 보여요. 누르면 할인 반찬 전체 목록이 열리고 손님이 바로 담을 수 있어요.">
          <label className="flex cursor-pointer items-center justify-between rounded-xl bg-gray-bg px-4 py-3">
            <span className="font-bold text-ink">오늘의 할인 배너 보이기</span>
            <input type="hidden" name="deal_banner_enabled" value={v.deal_banner_enabled ? "true" : "false"} />
            <button
              type="button"
              role="switch"
              aria-checked={v.deal_banner_enabled}
              onClick={() => setV((p) => ({ ...p, deal_banner_enabled: !p.deal_banner_enabled }))}
              className={`relative h-8 w-16 rounded-full transition ${v.deal_banner_enabled ? "bg-green-500" : "bg-gray-300"}`}
            >
              <span className={`absolute top-1 h-6 w-6 rounded-full bg-white shadow transition-all ${v.deal_banner_enabled ? "left-9" : "left-1"}`} />
              <span className="sr-only">{v.deal_banner_enabled ? "켜짐" : "꺼짐"}</span>
            </button>
          </label>
          <div className={v.deal_banner_enabled ? "space-y-5" : "space-y-5 opacity-50"}>
            <Field label="배너 제목">
              <input name="deal_banner_title" value={v.deal_banner_title} onChange={set("deal_banner_title")} className={input} />
            </Field>
            <Field label="배너 설명">
              <textarea name="deal_banner_subtitle" value={v.deal_banner_subtitle} onChange={set("deal_banner_subtitle")} rows={2} className={input} />
            </Field>
            <Field label="버튼 문구">
              <input name="deal_banner_button_text" value={v.deal_banner_button_text} onChange={set("deal_banner_button_text")} className={input} />
            </Field>
          </div>
          <Field
            label="👑 '최다 판매' 배지 자동 표시 개수"
            hint="실제 주문된 수량을 합쳐 판매 1위부터 이 개수만큼 자동으로 배지를 붙여요. 0 = 자동 표시 끄기 (메뉴별로 직접 켠 배지는 그대로 보여요)."
          >
            <input name="top_seller_count" type="number" min={0} max={20} value={v.top_seller_count} onChange={set("top_seller_count")} className={`${input} max-w-[160px]`} />
          </Field>
        </Card>

        <Card id="texts" title="📝 홈페이지 섹션 문구">
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label="반찬 목록 제목">
              <input name="menu_section_title" value={v.menu_section_title} onChange={set("menu_section_title")} className={input} required />
            </Field>
            <Field label="반찬 목록 설명">
              <input name="menu_section_subtitle" value={v.menu_section_subtitle} onChange={set("menu_section_subtitle")} className={input} />
            </Field>
          </div>
          <div className="space-y-4 rounded-xl border border-dashed border-line p-4">
            <p className="text-sm font-bold text-ink">🥕 마일리지 혜택 배너</p>
            <p className="text-xs text-sub">
              문구에 <code className="rounded bg-gray-bg px-1">{"{적립률}"}</code> 을 쓰면 아래 &apos;충전 보너스율&apos; 숫자로,{" "}
              <code className="rounded bg-gray-bg px-1">{"{10만원보너스}"}</code> 를 쓰면 10만원 충전 시 보너스 금액으로 자동으로 바뀌어요.
            </p>
            <Field label="작은 꼬리표">
              <input name="mileage_banner_label" value={v.mileage_banner_label} onChange={set("mileage_banner_label")} className={input} />
            </Field>
            <Field label="큰 제목" hint={`미리보기: ${fillMileageTemplate(v.mileage_banner_title, rate)}`}>
              <input name="mileage_banner_title" value={v.mileage_banner_title} onChange={set("mileage_banner_title")} className={input} />
            </Field>
            <Field label="설명" hint={`미리보기: ${fillMileageTemplate(v.mileage_banner_desc, rate)}`}>
              <input name="mileage_banner_desc" value={v.mileage_banner_desc} onChange={set("mileage_banner_desc")} className={input} />
            </Field>
          </div>
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label="배송지역 확인 제목">
              <input name="area_section_title" value={v.area_section_title} onChange={set("area_section_title")} className={input} />
            </Field>
            <Field label="배송지역 안내 문구">
              <input name="area_section_desc" value={v.area_section_desc} onChange={set("area_section_desc")} className={input} />
            </Field>
          </div>
        </Card>

        <Card id="delivery" title="⏰ 주문·배송 안내 · 배송비">
          <Field label="당일 주문 마감 시간" hint="이 시간까지 주문하면 다음 날 새벽 6~9시에 배송돼요. 맨 위 카운트다운에 바로 반영돼요.">
            <input type="time" name="order_cutoff_time" value={v.order_cutoff_time} onChange={set("order_cutoff_time")} className={input} required />
          </Field>
          <Field label="배송 안내 문구" hint="하단 정보와 주문 화면에 표시돼요.">
            <input name="delivery_notice" value={v.delivery_notice} onChange={set("delivery_notice")} className={input} />
          </Field>
          <div className="space-y-3 rounded-xl bg-gray-bg p-4">
            <p className="font-bold text-ink">🚚 배송 방식별 배송비</p>
            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <span className="mb-1.5 block font-bold text-ink">🌙 새벽배송</span>
                <p className="rounded-lg border border-line bg-white px-4 py-3 font-bold text-green-700">항상 무료</p>
              </div>
              <Field label="⏰ 지정시간 배송비 (원)">
                <input name="scheduled_delivery_fee" type="number" min={0} max={100000} step={100} value={v.scheduled_delivery_fee} onChange={set("scheduled_delivery_fee")} className={input} required />
              </Field>
              <Field label="⚡ 즉시배송비 (원)">
                <input name="express_delivery_fee" type="number" min={0} max={100000} step={100} value={v.express_delivery_fee} onChange={set("express_delivery_fee")} className={input} required />
              </Field>
            </div>
            <p className="text-xs text-sub">저장하면 주문 화면의 배송 방식 버튼과 결제 금액에 바로 반영돼요. 0원으로 두면 &apos;무료&apos;로 표시돼요.</p>
          </div>
        </Card>

        <Card id="bank" title="🏦 마일리지 충전 & 입금 계좌" desc="손님 마일리지 충전 창과 주문 화면에 그대로 보여요.">
          <Field label="마일리지 충전 보너스율 (%)" hint="예: 5 → 10만원 충전 시 5,000P 추가 적립">
            <input type="number" name="mileage_bonus_rate" min={0} max={100} step={0.5} value={v.mileage_bonus_rate} onChange={set("mileage_bonus_rate")} className={input} required />
          </Field>
          <div className="grid gap-5 sm:grid-cols-3">
            <Field label="은행명" hint="목록에 없으면 직접 입력">
              <input name="bank_name" list="bank-list" value={v.bank_name} onChange={set("bank_name")} className={input} required />
              <datalist id="bank-list">
                {BANKS.map((b) => (
                  <option key={b} value={b} />
                ))}
              </datalist>
            </Field>
            <Field label="계좌번호" hint="숫자와 - 만">
              <input name="bank_account_number" inputMode="numeric" value={v.bank_account_number} onChange={set("bank_account_number")} className={input} required />
            </Field>
            <Field label="예금주명">
              <input name="bank_account_holder" value={v.bank_account_holder} onChange={set("bank_account_holder")} className={input} required />
            </Field>
          </div>
          <p className="rounded-xl bg-[#FFF4EC] px-4 py-3 text-center text-lg font-extrabold text-ink">
            🏦 {v.bank_name} {v.bank_account_number} <span className="text-base font-bold text-sub">(예금주 {v.bank_account_holder})</span>
          </p>
        </Card>

        <Card id="footer" title="🏠 하단 가게 정보">
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label="대표자명">
              <input name="owner_name" value={v.owner_name} onChange={set("owner_name")} className={input} required />
            </Field>
            <Field label="전화번호">
              <input name="footer_phone" value={v.footer_phone ?? ""} onChange={set("footer_phone")} className={input} placeholder="1588-0000" />
            </Field>
          </div>
          <Field label="가게 주소">
            <input name="footer_address" value={v.footer_address ?? ""} onChange={set("footer_address")} className={input} />
          </Field>
          <Field label="이메일 (선택)">
            <input type="email" name="footer_email" value={v.footer_email ?? ""} onChange={set("footer_email")} className={input} />
          </Field>
          <Field label="사업자 정보" hint="사업자등록번호, 통신판매업 신고번호 등">
            <input name="footer_business_info" value={v.footer_business_info} onChange={set("footer_business_info")} className={input} />
          </Field>
        </Card>
      </div>

      {/* 오른쪽: 미리보기 + 저장 버튼 (스크롤해도 따라옴) */}
      <aside className="space-y-4 lg:sticky lg:top-36 lg:self-start">
        <div className="max-h-[60vh] overflow-y-auto rounded-2xl bg-white shadow-card">
          <p className="sticky top-0 z-10 border-b border-line bg-white px-4 py-2 text-xs font-bold text-sub">👀 홈페이지 미리보기</p>
          {v.top_banner_notice && <div className="bg-ink px-3 py-1.5 text-center text-[11px] text-white">{v.top_banner_notice}</div>}
          <div className="flex items-center gap-2 border-b border-line px-4 py-3 text-lg font-extrabold text-brand">
            {v.logo_image_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={v.logo_image_url} alt="" className="h-7 w-auto" />
            ) : (
              <span>🍱</span>
            )}
            {v.store_name}
          </div>
          <div
            className="bg-stone-700 bg-cover bg-center px-4 py-7 text-white"
            style={{
              backgroundImage: v.hero_image_url
                ? `linear-gradient(90deg, rgba(40,20,5,${overlay}), rgba(40,20,5,${overlay * 0.4})), url('${v.hero_image_url}')`
                : undefined,
            }}
          >
            {v.hero_badge_text && <span className="rounded-full bg-brand px-2 py-0.5 text-[9px] font-bold">{v.hero_badge_text}</span>}
            <p className="mt-2 whitespace-pre-line text-base font-extrabold leading-snug">{v.hero_title}</p>
            <p className="mt-1 text-xs text-white/80">{v.hero_subtitle}</p>
            <span className="mt-3 inline-block rounded-full bg-white px-3 py-1 text-[11px] font-bold text-brand">{v.hero_button_text}</span>
          </div>
          {v.deal_banner_enabled && v.deal_banner_title && (
            <div className="m-3 flex items-center justify-between gap-2 rounded-xl bg-gradient-to-r from-rose-600 to-orange-400 p-3 text-white">
              <div>
                <p className="text-sm font-extrabold">{v.deal_banner_title}</p>
                <p className="text-[11px] text-white/85">{v.deal_banner_subtitle}</p>
              </div>
              <span className="shrink-0 rounded-full bg-white px-2 py-0.5 text-[10px] font-bold text-rose-600">{v.deal_banner_button_text}</span>
            </div>
          )}
          {rate > 0 && v.mileage_banner_title && (
            <div className="m-3 rounded-xl bg-gradient-to-r from-[#FF8A3D] to-[#FF6F0F] p-3 text-white">
              <p className="text-[10px] font-bold">{v.mileage_banner_label}</p>
              <p className="text-sm font-extrabold">{fillMileageTemplate(v.mileage_banner_title, rate)}</p>
            </div>
          )}
          <p className="px-4 pt-2 text-sm font-extrabold text-ink">{v.menu_section_title}</p>
          <p className="px-4 pb-3 text-[11px] text-sub">{v.menu_section_subtitle}</p>
          <div className="bg-ink px-4 py-3 text-[11px] leading-relaxed text-gray-400">
            <p className="font-bold text-white">{v.store_name}</p>
            <p>대표 {v.owner_name} · {v.footer_phone}</p>
            <p>{v.footer_address}</p>
            <p>{v.footer_business_info}</p>
            <p>주문 마감 {v.order_cutoff_time} · {v.delivery_notice}</p>
          </div>
        </div>

        <ResultBanner result={result} />

        <button
          type="submit"
          disabled={pending}
          className="w-full rounded-xl bg-brand py-4 text-lg font-extrabold text-white shadow-lg transition hover:bg-brand-hover disabled:opacity-60"
        >
          {pending ? "저장 중..." : "💾 저장 및 즉시 반영"}
        </button>
      </aside>
    </form>
  );
}
