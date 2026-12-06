"use client";

import { cart } from "@/lib/cart-store";
import { logoutAction } from "../user-actions";

/** 로그아웃 버튼: 서버 세션 삭제 전에 브라우저 장바구니를 즉시 비움 */
export default function LogoutButton() {
  return (
    <form action={logoutAction} onSubmit={() => cart.clear()}>
      <button className="whitespace-nowrap text-sub hover:text-brand">로그아웃</button>
    </form>
  );
}
