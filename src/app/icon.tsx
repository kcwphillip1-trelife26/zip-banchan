import { ImageResponse } from "next/og";
import { AppIconArt } from "@/lib/app-icon";

/** 앱 아이콘 192·512 (PWA 매니페스트·파비콘) — /icon/192, /icon/512 */
export function generateImageMetadata() {
  return [
    { id: "192", size: { width: 192, height: 192 }, contentType: "image/png" },
    { id: "512", size: { width: 512, height: 512 }, contentType: "image/png" },
  ];
}

export default async function Icon({ id }: { id: Promise<string | number> }) {
  const px = Number(await id) === 512 ? 512 : 192;
  return new ImageResponse(<AppIconArt size={px} />, { width: px, height: px });
}
