import { ImageResponse } from "next/og";
import { AdminIconArt } from "@/lib/app-icon";

/** 관리자 앱 iPhone 홈 화면 아이콘 (다크 네이비) */
export const size = { width: 180, height: 180 };
export const contentType = "image/png";

export default function AppleIcon() {
  return new ImageResponse(<AdminIconArt size={180} />, size);
}
