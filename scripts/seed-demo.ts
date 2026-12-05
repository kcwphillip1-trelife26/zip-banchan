/**
 * 관리자 화면 확인용 데모 데이터 (회원 2명, 내일 새벽배송 주문 2건, 마일리지 충전 신청 2건).
 * 공동현관 비밀번호는 실제 앱과 같은 AES-256-GCM 함수로 암호화해서 저장합니다.
 *
 *   npm run db:seed-demo           # 데모 데이터 넣기
 *   npm run db:seed-demo -- --clean  # 데모 데이터만 삭제 (login_id 가 demo_ 로 시작)
 */
import { config } from "dotenv";
import { join } from "node:path";
import { neon } from "@neondatabase/serverless";
import { encryptField } from "../src/lib/crypto";

config({ path: join(process.cwd(), ".env"), quiet: true });
const sql = neon(process.env.DATABASE_URL!);

async function clean() {
  await sql`DELETE FROM orders WHERE user_id IN (SELECT id FROM users WHERE login_id LIKE 'demo\\_%')`;
  await sql`DELETE FROM users WHERE login_id LIKE 'demo\\_%'`; // mileage_requests 는 CASCADE
  console.log("✔ 데모 데이터 삭제 완료");
}

async function seed() {
  await clean();
  const users = [
    { login_id: "demo_kim", name: "김데모", phone: "010-1111-2222", postcode: "06236", address: "서울 강남구 테헤란로 123", detail: "101동 1203호", door: "#1234*", ecName: "김보호", ecPhone: "010-9999-0000" },
    { login_id: "demo_lee", name: "이샘플", phone: "010-3333-4444", postcode: "04524", address: "서울 중구 세종대로 110", detail: "3층", door: "종+5678", ecName: "이가족", ecPhone: "010-8888-7777" },
  ];
  for (const u of users) {
    const [row] = (await sql`
      INSERT INTO users (login_id, password_hash, name, phone, postcode, address, address_detail,
                         entrance_password_enc, emergency_contact_name, emergency_contact_phone, mileage_balance)
      VALUES (${u.login_id}, 'demo-not-a-real-hash', ${u.name}, ${u.phone}, ${u.postcode}, ${u.address}, ${u.detail},
              ${encryptField(u.door)}, ${u.ecName}, ${u.ecPhone}, 3000)
      RETURNING id
    `) as { id: number }[];

    await sql`
      INSERT INTO orders (order_no, user_id, items, total_amount, delivery_date, recipient_name, recipient_phone,
                          postcode, address, address_detail, entrance_password_enc, delivery_note, status)
      VALUES (${"DEMO-" + u.login_id}, ${row.id},
              ${JSON.stringify([{ menu_id: 0, name: "소고기 장조림", price: 8900, qty: 1 }, { menu_id: 0, name: "시금치 나물", price: 4500, qty: 2 }])}::jsonb,
              17900, (now() AT TIME ZONE 'Asia/Seoul')::date + 1, ${u.name}, ${u.phone},
              ${u.postcode}, ${u.address}, ${u.detail}, ${encryptField(u.door)}, '문 앞 보온박스에 놓아주세요', 'paid')
    `;
    await sql`
      INSERT INTO mileage_requests (user_id, amount, bonus_rate, bonus_amount, depositor_name)
      SELECT ${row.id}, 100000, mileage_bonus_rate, floor(100000 * mileage_bonus_rate / 100)::int, ${u.name}
      FROM site_settings WHERE id = 1
    `;
  }
  console.log("✔ 데모 데이터 생성: 회원 2명, 내일 주문 2건, 충전 신청 2건");
}

(process.argv.includes("--clean") ? clean() : seed()).catch((e) => {
  console.error("✖", e.message);
  process.exit(1);
});
