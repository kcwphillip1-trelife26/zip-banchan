import { ImageResponse } from "next/og";
import { AdminIconArt } from "@/lib/app-icon";

/** 관리자 앱 아이콘 192·512 (관리자 매니페스트·파비콘) — /admin/icon/192, /admin/icon/512 */
export function generateImageMetadata() {
  return [
    { id: "192", size: { width: 192, height: 192 }, contentType: "image/png" },
    { id: "512", size: { width: 512, height: 512 }, contentType: "image/png" },
  ];
}

export default async function Icon({ id }: { id: Promise<string | number> }) {
  const px = Number(await id) === 512 ? 512 : 192;
  return new ImageResponse(<AdminIconArt size={px} />, { width: px, height: px });
}
