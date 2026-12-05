import Link from "next/link";
import { connection } from "next/server";
import { getCategories, getSiteSettings } from "@/lib/db";
import { getCurrentUser } from "@/lib/user-auth";
import AiCurator from "./_components/AiCurator";
import CartSessionGuard from "./_components/CartSessionGuard";
import CountdownBanner from "./_components/CountdownBanner";
import HeaderCartButton from "./_components/HeaderCartButton";
import LogoutButton from "./_components/LogoutButton";

export default async function ShopLayout({ children }: { children: React.ReactNode }) {
  await connection(); // 요청마다 DB 설정을 새로 읽음 → 관리자 저장 즉시 반영
  const [s, user, categories] = await Promise.all([getSiteSettings(), getCurrentUser(), getCategories()]);

  return (
    <>
      <CartSessionGuard sessionKey={user?.session_key ?? "guest"} />
      <CountdownBanner cutoff={s.order_cutoff_time} />
      {s.top_banner_notice && (
        <div className="bg-ink py-2 text-center text-[13px] text-white">{s.top_banner_notice}</div>
      )}

      <header className="sticky top-0 z-40 border-b border-line bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-[1100px] items-center justify-between gap-4 px-5 py-4">
          <div className="flex items-center gap-6">
            <Link href="/" className="flex items-center gap-2 text-[26px] font-extrabold text-brand">
              {s.logo_image_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={s.logo_image_url} alt={s.store_name} className="h-10 w-auto" />
              ) : (
                <span>🍱</span>
              )}
              <span>{s.store_name}</span>
            </Link>

            {/* 카테고리 필터는 본문 '오늘의 반찬' 섹션의 알약 탭에서만 */}
            <Link href="/#menu" className="hidden py-2 font-bold text-ink hover:text-brand md:block">
              오늘의 반찬
            </Link>
          </div>

          <nav className="flex items-center gap-2 text-sm sm:gap-4">
            {user ? (
              <>
                <Link href="/mypage" className="hidden text-ink hover:text-brand sm:block">
                  <b>{user.name}</b>님 · <b className="text-brand">{user.mileage_balance.toLocaleString()}P</b>
                </Link>
                <Link href="/mypage" className="font-semibold text-sub hover:text-brand">마이페이지</Link>
                <LogoutButton />
              </>
            ) : (
              <>
                <Link href="/login" className="font-semibold text-sub hover:text-brand">로그인</Link>
                <Link href="/signup" className="rounded-full bg-ink px-4 py-2 font-bold text-white hover:bg-black">회원가입</Link>
              </>
            )}
            <HeaderCartButton />
          </nav>
        </div>
      </header>

      <main className="flex-1">{children}</main>

      <footer className="mt-20 bg-ink py-10 text-sm text-gray-400">
        <div className="mx-auto max-w-[1100px] space-y-1 px-5">
          <p className="text-base font-bold text-white">{s.store_name}</p>
          <p>대표자 {s.owner_name}</p>
          {s.footer_address && <p>{s.footer_address}</p>}
          <p>
            {s.footer_phone && <>고객센터 {s.footer_phone}</>}
            {s.footer_email && <> · {s.footer_email}</>}
          </p>
          {s.footer_business_info && <p>{s.footer_business_info}</p>}
          <p>주문 마감 {s.order_cutoff_time}{s.delivery_notice && <> · {s.delivery_notice}</>}</p>
        </div>
      </footer>

      <AiCurator categories={categories.map((c) => ({ name: c.name, emoji: c.emoji }))} />
    </>
  );
}
