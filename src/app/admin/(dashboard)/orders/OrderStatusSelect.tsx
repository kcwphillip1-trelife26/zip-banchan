"use client";

import { useState, useTransition } from "react";
import { ORDER_STATUSES, type OrderStatus } from "@/lib/menu-constants";
import { updateOrderStatus } from "../../cms-actions";

const COLORS: Record<OrderStatus, string> = {
  pending: "bg-gray-100 text-gray-700",
  paid: "bg-blue-100 text-blue-800",
  preparing: "bg-amber-100 text-amber-800",
  delivering: "bg-violet-100 text-violet-800",
  delivered: "bg-green-100 text-green-800",
  cancelled: "bg-red-100 text-red-700",
};

export default function OrderStatusSelect({ orderId, status }: { orderId: number; status: OrderStatus }) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState("");

  return (
    <div className="flex flex-col gap-2">
      <span className="text-sm font-bold text-ink">배송 상태</span>
      <select
        value={status}
        disabled={pending}
        onChange={(e) => {
          const next = e.target.value as OrderStatus;
          if (next === "cancelled" && !confirm("이 주문을 취소 처리할까요?")) return;
          start(async () => setMsg((await updateOrderStatus(orderId, next)).message));
        }}
        className={`rounded-lg px-3 py-3 font-bold outline-none ${COLORS[status]}`}
      >
        {Object.entries(ORDER_STATUSES).map(([k, label]) => (
          <option key={k} value={k}>
            {label}
          </option>
        ))}
      </select>
      <p className="text-xs text-sub">{pending ? "변경 중..." : msg}</p>
    </div>
  );
}
