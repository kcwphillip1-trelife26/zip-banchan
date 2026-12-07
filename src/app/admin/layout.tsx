import type { Metadata, Viewport } from "next";

/**
 * /admin 전체(로그인 화면 포함) 공통: 손님용 앱 대신 "집반찬 관리자" 앱으로 설치되도록
 * - 매니페스트는 관리자용만 연결 (루트 /manifest.webmanifest 링크를 덮어씀)
 * - 아이콘은 app/admin/icon.tsx, apple-icon.tsx 가 루트 아이콘 대신 연결됨
 */
export const metadata: Metadata = {
  manifest: "/admin/manifest.webmanifest",
  applicationName: "집반찬 관리자",
  appleWebApp: { capable: true, title: "집반찬 관리자", statusBarStyle: "black" },
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  themeColor: "#111827",
};

/**
 * 화면 코드가 뜨기 전에 실행되는 아주 작은 스크립트:
 * ① 브라우저의 설치 신호(beforeinstallprompt)는 페이지가 열리자마자 한 번만 오므로 먼저 잡아 둠
 *    → 관리자 버튼(AdminAppButtons)이 나중에 떠도 [관리자 전용 앱 설치하기]로 바로 설치 팝업을 띄울 수 있음
 * ② 지금 창이 "관리자 앱"으로 실행됐는지, "손님용 앱" 안에서 /admin 으로 들어왔는지 기록 (첫 화면 주소로 판단)
 */
const EARLY = `(function(){try{
var w=window;w.__jbAdminInstall=null;
w.addEventListener("beforeinstallprompt",function(e){e.preventDefault();w.__jbAdminInstall=e;w.dispatchEvent(new Event("jb-admin-installable"));});
w.addEventListener("appinstalled",function(){w.__jbAdminInstall=null;w.__jbAdminInstalled=true;w.dispatchEvent(new Event("jb-admin-installed"));});
var sa=w.matchMedia&&w.matchMedia("(display-mode: standalone)").matches||navigator.standalone===true;
if(sa&&!sessionStorage.getItem("jb_launch")){sessionStorage.setItem("jb_launch",/^\\/admin/.test(location.pathname)?"admin":"customer");}
}catch(e){}})();`;

export default function AdminRootLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: EARLY }} />
      {children}
    </>
  );
}
