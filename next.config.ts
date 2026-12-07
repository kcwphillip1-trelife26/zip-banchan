import type { NextConfig } from "next";

const securityHeaders = [
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(self)" },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  images: {
    remotePatterns: [{ protocol: "https", hostname: "images.unsplash.com" }],
  },
  // 알림 아이콘 주소 /admin/icon → 실제 관리자 앱 아이콘(192px)으로 연결 (icon.tsx 는 /admin/icon/192·512 로만 만들어짐)
  async rewrites() {
    return [{ source: "/admin/icon", destination: "/admin/icon/192" }];
  },
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      // 서비스 워커는 항상 최신 파일을 받도록 (캐시되면 업데이트가 늦게 반영됨)
      {
        source: "/sw.js",
        headers: [
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Content-Type", value: "application/javascript; charset=utf-8" },
        ],
      },
    ];
  },
};

export default nextConfig;
