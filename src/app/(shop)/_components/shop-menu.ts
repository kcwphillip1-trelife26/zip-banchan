/** 손님 화면 반찬 카드 데이터 + 장바구니 변환 (MenuBrowser·DealPicker 공용) */

export type ShopMenu = {
  id: number;
  name: string;
  category: string;
  price: number; // 정가
  ingredients: string;
  allergens: string[];
  tags: string[];
  spice_level: number;
  shelf_life_days: number;
  description: string;
  image_url: string | null;
  is_sold_out: boolean;
  rating_avg: number | null;
  review_count: number;
  discount_rate: number;
  sale_price: number; // 할인가 (할인 없으면 정가와 같음)
  is_new: boolean;
  is_best: boolean;
  top_seller: boolean;
};

export type DealBanner = { enabled: boolean; title: string; subtitle: string; button: string };

/** 장바구니에 넣을 값 (결제 단가 = 할인가. 실제 결제 금액은 서버가 DB 로 다시 계산) */
export const toCartItem = (m: Pick<ShopMenu, "id" | "name" | "price" | "sale_price" | "discount_rate" | "image_url">) => ({
  id: m.id,
  name: m.name,
  price: m.sale_price,
  list_price: m.price,
  discount_rate: m.discount_rate,
  image_url: m.image_url,
});
