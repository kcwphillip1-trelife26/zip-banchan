import { getMenus, getSiteSettings } from "@/lib/db";
import { deliveryPlan, formatKoreanDate, isDeliverableAddress } from "@/lib/delivery";
import { requireUser } from "@/lib/user-auth";
import CheckoutForm from "./CheckoutForm";

export const metadata = { title: "주문·결제 | 집반찬" };

export default async function CheckoutPage() {
  const user = await requireUser("/checkout");
  const [settings, menus] = await Promise.all([getSiteSettings(), getMenus()]);
  const plan = deliveryPlan(settings.order_cutoff_time);

  return (
    <div className="mx-auto max-w-5xl px-5 py-12">
      <h1 className="mb-8 text-3xl font-extrabold text-ink">주문·결제</h1>
      <CheckoutForm
        user={user}
        deliverable={isDeliverableAddress(user.address)}
        deliveryLabel={`${plan.isTomorrow ? "내일" : "모레"} ${formatKoreanDate(plan.deliveryDate)}`}
        // 결제 금액은 서버가 다시 계산하지만, 화면에도 현재 DB 가격·품절 상태로 보여줌
        prices={menus.map((m) => ({ id: m.id, price: m.price, sale_price: m.sale_price, discount_rate: m.discount_rate, is_sold_out: m.is_sold_out }))}
        account={{
          bank_name: settings.bank_name,
          bank_account_number: settings.bank_account_number,
          bank_account_holder: settings.bank_account_holder,
        }}
        deliveryNotice={settings.delivery_notice}
        fees={{ scheduled_delivery_fee: settings.scheduled_delivery_fee, express_delivery_fee: settings.express_delivery_fee }}
      />
    </div>
  );
}
