"use client";

import { useEffect } from "react";
import { cart } from "@/lib/cart-store";

/** 로그인·로그아웃으로 세션이 바뀌면 이전 세션의 장바구니를 비웁니다 */
export default function CartSessionGuard({ sessionKey }: { sessionKey: string }) {
  useEffect(() => {
    cart.syncOwner(sessionKey);
  }, [sessionKey]);
  return null;
}
