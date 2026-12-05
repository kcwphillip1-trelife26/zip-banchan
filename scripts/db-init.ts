/**
 * DB 초기화 스크립트: db/schema.sql 을 Neon PostgreSQL 에 적용합니다.
 * 실행: npm run db:init
 * (여러 번 실행해도 기존 데이터는 지워지지 않습니다.)
 */
import { config } from "dotenv";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Pool } from "@neondatabase/serverless";

config({ path: join(process.cwd(), ".env"), quiet: true });

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL 이 .env 에 없습니다.");

  const schema = readFileSync(join(process.cwd(), "db", "schema.sql"), "utf8");
  const pool = new Pool({ connectionString: url });

  try {
    console.log("▶ schema.sql 적용 중...");
    await pool.query(schema);

    const { rows: tables } = await pool.query(
      `SELECT table_name FROM information_schema.tables
       WHERE table_schema = 'public' ORDER BY table_name`
    );
    const { rows: ext } = await pool.query(
      `SELECT extversion FROM pg_extension WHERE extname = 'vector'`
    );
    const { rows: settings } = await pool.query(
      `SELECT store_name, order_cutoff_time, mileage_bonus_rate FROM site_settings WHERE id = 1`
    );

    console.log("✔ 완료");
    console.log("  pgvector:", ext[0]?.extversion ?? "미설치");
    console.log("  tables  :", tables.map((t) => t.table_name).join(", "));
    console.log("  site_settings 기본값:", settings[0]);
  } finally {
    await pool.end();
  }
}

main().catch((err) => {
  console.error("✖ DB 초기화 실패:", err.message);
  process.exit(1);
});
