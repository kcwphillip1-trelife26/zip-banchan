import type { Metadata } from "next";
import { requireAdmin } from "@/lib/admin-auth";
import { getDashboardCounts, getSiteSettings } from "@/lib/db";
import { logoutAction } from "../actions";
import AdminTabs from "../_components/AdminTabs";
import AdminAppButtons from "../_components/AdminAppButtons";
import AdminOrderAlerts from "../_components/AdminOrderAlerts";

export const metadata: Metadata = {
  title: "집반찬 관리자 CMS",
  robots: { index: false, follow: false },
}; // 관리자 앱 매니페스트·아이콘은 상위 app/admin/layout.tsx

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  await requireAdmin(); // proxy 에 이은 2차 검증
  const [settings, counts] = await Promise.all([getSiteSettings(), getDashboardCounts()]);

  return (
    <div className="min-h-screen bg-gray-bg">
      {/* 관리자 전용 제어 배너 */}
      <div className="sticky top-0 z-50 bg-ink text-white shadow-lg">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-3">
            <span className="relative flex h-3 w-3">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-green-400 opacity-75" />
              <span className="relative inline-flex h-3 w-3 rounded-full bg-green-500" />
            </span>
            <span className="font-bold">관리자 모드 작동 중</span>
            <span className="hidden text-sm text-gray-400 sm:inline">· {settings.store_name} 관리 센터</span>
          </div>
          <div className="flex items-center gap-2">
            <a
              href="/"
              target="_blank"
              rel="noopener"
              className="rounded-lg bg-brand px-4 py-2 text-sm font-bold hover:bg-brand-hover"
            >
              🖥️ 사용자 화면 새 창으로 보기
            </a>
            <form action={logoutAction}>
              <button className="rounded-lg border border-white/30 px-4 py-2 text-sm font-bold hover:bg-white/10">
                로그아웃
              </button>
            </form>
          </div>
          {/* 휴대폰·PC: 관리자 전용 앱 설치 · 주문 알림 권한 켜기 · 테스트 알림 */}
          <AdminAppButtons />
        </div>
      </div>

      <AdminTabs tomorrowOrders={counts.tomorrow_orders} pendingMileage={counts.pending_mileage} />

      <main className="mx-auto max-w-6xl px-4 py-8">{children}</main>

      {/* 새 결제 완료 주문 실시간 알림창 + 띵동 (7초 간격 확인) */}
      <AdminOrderAlerts />
    </div>
  );
}
