import { getMenus } from "@/lib/db";
import CartView from "./CartView";

export const metadata = { title: "장바구니 | 집반찬" };

export default async function CartPage() {
  // 장바구니에 담긴 뒤 가격·할인율이 바뀌었을 수 있으니 지금 DB 값으로 보여줌
  const menus = await getMenus();
  return (
    <div className="mx-auto max-w-3xl px-5 py-12">
      <h1 className="mb-8 text-3xl font-extrabold text-ink">🛒 장바구니</h1>
      <CartView
        prices={menus.map((m) => ({ id: m.id, price: m.price, sale_price: m.sale_price, discount_rate: m.discount_rate, is_sold_out: m.is_sold_out }))}
      />
    </div>
  );
}
