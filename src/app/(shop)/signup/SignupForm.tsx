"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { DELIVERY_AREAS, DOOR_LOCATIONS, isDeliverableAddress } from "@/lib/delivery";
import { signupAction, type FormResult } from "../user-actions";
import PostcodeButton from "../_components/PostcodeButton";

export const inputCls =
  "w-full rounded-xl border border-line bg-white px-4 py-3 text-[15px] outline-none focus:border-brand focus:ring-2 focus:ring-brand/20";

export function Section({ title, desc, children }: { title: string; desc?: string; children: React.ReactNode }) {
  return (
    <section className="space-y-4 rounded-3xl border border-line bg-white p-6">
      <div>
        <h2 className="text-lg font-extrabold text-ink">{title}</h2>
        {desc && <p className="mt-0.5 text-sm text-sub">{desc}</p>}
      </div>
      {children}
    </section>
  );
}

export function Label({ text, children }: { text: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-bold text-ink">{text}</span>
      {children}
    </label>
  );
}

export default function SignupForm({ next }: { next: string }) {
  const [result, action, pending] = useActionState<FormResult | null, FormData>(signupAction, null);
  // 서버 오류로 다시 그려져도 입력값이 남도록 controlled 로 관리
  const [addr, setAddr] = useState<{ postcode: string; address: string; bname?: string }>({ postcode: "", address: "" });
  const [entranceMode, setEntranceMode] = useState<"password" | "none">("password");
  const deliverable = addr.address ? isDeliverableAddress(addr.address) : null;
  const f = result?.fields ?? {}; // 오류 후 입력값 복원 (비밀번호 제외)

  return (
    <form action={action} className="mt-8 space-y-6">
      <input type="hidden" name="next" value={next} />

      <Section title="1. 로그인 정보">
        <Label text="아이디">
          <input name="login_id" defaultValue={f.login_id} autoComplete="username" placeholder="영문 소문자·숫자 4~20자" className={inputCls} required />
        </Label>
        <div className="grid gap-4 sm:grid-cols-2">
          <Label text="비밀번호">
            <input name="password" type="password" autoComplete="new-password" placeholder="8자 이상" className={inputCls} required minLength={8} />
          </Label>
          <Label text="비밀번호 확인">
            <input name="password_confirm" type="password" autoComplete="new-password" className={inputCls} required />
          </Label>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Label text="이름">
            <input name="name" defaultValue={f.name} autoComplete="name" className={inputCls} required />
          </Label>
          <Label text="휴대폰 번호">
            <input name="phone" defaultValue={f.phone} type="tel" autoComplete="tel" placeholder="010-1234-5678" className={inputCls} required />
          </Label>
        </div>
        <Label text="이메일 (선택)">
          <input name="email" defaultValue={f.email} type="email" autoComplete="email" className={inputCls} />
        </Label>
      </Section>

      <Section title="2. 새벽배송 받을 주소" desc={`현재 서울 ${DELIVERY_AREAS.join("·")}에 새벽배송 중이에요.`}>
        <div className="flex gap-2">
          <input name="postcode" value={addr.postcode} readOnly placeholder="우편번호" className={`${inputCls} w-32 bg-gray-bg`} required />
          <PostcodeButton onPick={(a) => setAddr({ postcode: a.postcode, address: a.address, bname: a.bname })} />
        </div>
        <input type="hidden" name="bname" value={addr.bname ?? ""} />
        <input name="address" value={addr.address} readOnly placeholder="우편번호 찾기를 눌러 주소를 선택해 주세요" className={`${inputCls} bg-gray-bg`} required />
        {deliverable !== null && (
          <p className={`rounded-xl px-4 py-2.5 text-sm font-bold ${deliverable ? "bg-green-50 text-green-800" : "bg-amber-50 text-amber-800"}`}>
            {deliverable
              ? "🎉 새벽배송 가능 지역이에요!"
              : "😢 아직 새벽배송 지역이 아니에요. 가입은 가능하지만, 주문은 배송 지역이 넓어지면 할 수 있어요."}
          </p>
        )}
        <Label text="상세주소">
          <input name="address_detail" defaultValue={f.address_detail} placeholder="예) 101동 1203호" className={inputCls} required />
        </Label>
      </Section>

      <Section title="3. 문 앞까지 안전하게" desc="새벽에 초인종을 누르지 않아요. 기사님이 헤매지 않도록 알려 주세요.">
        <div>
          <span className="mb-1.5 block text-sm font-bold text-ink">공동현관 출입 방법</span>
          <input type="hidden" name="entrance_mode" value={entranceMode} />
          <div className="grid grid-cols-2 gap-2">
            {[
              { v: "password", label: "🔑 비밀번호 있음" },
              { v: "none", label: "🚪 없음 (자유 출입)" },
            ].map((o) => (
              <button
                key={o.v}
                type="button"
                onClick={() => setEntranceMode(o.v as "password" | "none")}
                className={`rounded-xl border py-3 font-bold ${entranceMode === o.v ? "border-brand bg-brand/5 text-brand" : "border-line text-sub"}`}
              >
                {o.label}
              </button>
            ))}
          </div>
        </div>
        {entranceMode === "password" && (
          <Label text="공동현관 비밀번호 (🔒 암호화 저장)">
            <input name="entrance_password" autoComplete="off" placeholder="예) #1234*  또는  종 + 1234" className={inputCls} required />
          </Label>
        )}
        <Label text="물건 놓을 곳">
          <select name="door_location" key={f.door_location} defaultValue={f.door_location ?? DOOR_LOCATIONS[0]} className={inputCls}>
            {DOOR_LOCATIONS.map((d) => (
              <option key={d}>{d}</option>
            ))}
          </select>
        </Label>
        <div className="grid gap-4 sm:grid-cols-2">
          <Label text="비상연락처 이름 (관계)">
            <input name="emergency_contact_name" defaultValue={f.emergency_contact_name} placeholder="예) 남편, 경비실" className={inputCls} required />
          </Label>
          <Label text="비상연락처 번호">
            <input name="emergency_contact_phone" defaultValue={f.emergency_contact_phone} type="tel" placeholder="010-0000-0000" className={inputCls} required />
          </Label>
        </div>
        <Label text="배송 요청사항 (선택)">
          <input name="delivery_note" defaultValue={f.delivery_note} maxLength={200} placeholder="예) 강아지가 있어요, 노크하지 말아 주세요" className={inputCls} />
        </Label>
      </Section>

      <label className="flex items-start gap-3 rounded-2xl bg-gray-bg p-4 text-sm">
        <input type="checkbox" name="agree" className="mt-0.5 h-5 w-5 accent-brand" required />
        <span>
          <b>[필수] 개인정보 수집·이용 동의</b>
          <br />
          <span className="text-sub">주문·배송을 위해 이름, 연락처, 주소, 공동현관 비밀번호, 비상연락처를 수집하며 탈퇴 시 파기합니다.</span>
        </span>
      </label>

      {result && !result.ok && <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 font-semibold text-red-600">⚠️ {result.message}</p>}

      <button disabled={pending} className="w-full rounded-2xl bg-brand py-4 text-lg font-extrabold text-white shadow-lg hover:bg-brand-hover disabled:opacity-60">
        {pending ? "가입하는 중..." : "가입하고 새벽배송 시작하기"}
      </button>
      <p className="text-center text-sm text-sub">
        이미 회원이신가요? <Link href={`/login${next ? `?next=${encodeURIComponent(next)}` : ""}`} className="font-bold text-brand">로그인</Link>
      </p>
    </form>
  );
}
