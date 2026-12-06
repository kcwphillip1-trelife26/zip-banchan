import { ImageResponse } from "next/og";
import { AppIconArt } from "@/lib/app-icon";

/** iPhone 홈 화면 아이콘 (iOS 가 모서리를 자동으로 둥글게 깎음) */
export const size = { width: 180, height: 180 };
export const contentType = "image/png";

export default function AppleIcon() {
  return new ImageResponse(<AppIconArt size={180} />, size);
}
