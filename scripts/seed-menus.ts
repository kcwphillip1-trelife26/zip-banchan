/**
 * 샘플 반찬 메뉴 19개 (사진 없음) + AI 추천용 임베딩.
 * 실제 메뉴를 관리자 화면에서 등록하기 전, 쇼핑몰·AI 추천을 미리 확인하는 용도입니다.
 *
 *   npm run db:seed-menus            # 샘플 메뉴 넣기 (이미 같은 이름이 있으면 건너뜀)
 *   npm run db:seed-menus -- --clean # 샘플 메뉴만 삭제
 */
import { neon } from "@neondatabase/serverless";
import { createEmbedding } from "../src/lib/openai";
import { menuEmbeddingText } from "../src/lib/menu-embedding";

const sql = neon(process.env.DATABASE_URL!);

type M = {
  name: string; category: string; price: number; ingredients: string; allergens: string[];
  tags: string[]; spice_level: number; shelf_life_days: number; description: string;
};

const MENUS: M[] = [
  { name: "소고기 메추리알 장조림", category: "오늘의 갓 만든 반찬", price: 8900, ingredients: "소고기 홍두깨살, 메추리알, 간장, 마늘, 꽈리고추", allergens: ["쇠고기", "달걀", "대두", "밀"], tags: ["아이반찬", "도시락", "밥도둑"], spice_level: 0, shelf_life_days: 5, description: "결대로 찢은 부드러운 소고기와 메추리알을 달큰한 간장에 졸였어요. 짭조름한 국물에 밥만 비벼도 한 그릇 뚝딱이에요." },
  { name: "새우 애호박볶음", category: "오늘의 갓 만든 반찬", price: 6500, ingredients: "새우, 애호박, 양파, 마늘", allergens: ["새우"], tags: ["아이반찬", "담백"], spice_level: 0, shelf_life_days: 2, description: "탱글한 새우와 달큰한 애호박을 소금 간만 살짝 해서 볶았어요. 순하고 담백해서 아이들도 잘 먹어요." },
  { name: "오징어 숙회 초무침", category: "오늘의 갓 만든 반찬", price: 9500, ingredients: "오징어, 오이, 양파, 초고추장", allergens: ["오징어", "대두", "밀"], tags: ["입맛돋움", "새콤달콤"], spice_level: 2, shelf_life_days: 2, description: "아침에 데친 오징어를 새콤달콤 초고추장에 버무렸어요. 입맛 없을 때 딱이에요." },
  { name: "맑은 소고기 뭇국", category: "국·찌개", price: 7900, ingredients: "소고기 양지, 무, 대파, 국간장", allergens: ["쇠고기", "대두", "밀"], tags: ["아이반찬", "국물", "속편한"], spice_level: 0, shelf_life_days: 3, description: "양지를 오래 끓여 맑고 시원한 국물에 무가 푹 익었어요. 맵지 않아 온 가족이 함께 먹기 좋아요." },
  { name: "엄마표 된장찌개", category: "국·찌개", price: 7500, ingredients: "된장, 두부, 애호박, 감자, 양파, 청양고추 약간", allergens: ["대두", "밀"], tags: ["국물", "집밥"], spice_level: 1, shelf_life_days: 3, description: "집된장으로 구수하게 끓인 찌개예요. 두부와 채소가 듬뿍 들어 데우기만 하면 저녁 준비 끝." },
  { name: "얼큰 돼지고기 김치찌개", category: "국·찌개", price: 8500, ingredients: "묵은지, 돼지고기 앞다리, 두부, 대파", allergens: ["돼지고기", "대두"], tags: ["국물", "얼큰"], spice_level: 2, shelf_life_days: 3, description: "푹 익은 묵은지와 돼지고기를 넉넉히 넣고 얼큰하게 끓였어요." },
  { name: "새우 미역국", category: "국·찌개", price: 7900, ingredients: "미역, 새우, 참기름, 국간장", allergens: ["새우", "대두", "밀"], tags: ["국물", "아이반찬"], spice_level: 0, shelf_life_days: 2, description: "참기름에 달달 볶은 미역과 새우로 끓여 감칠맛이 깊어요." },
  { name: "고추장 제육볶음", category: "메인요리", price: 11900, ingredients: "돼지고기 앞다리, 고추장, 양파, 대파", allergens: ["돼지고기", "대두", "밀"], tags: ["밥도둑", "든든"], spice_level: 2, shelf_life_days: 3, description: "매콤달콤 양념에 하룻밤 재운 돼지고기를 불맛 나게 볶았어요." },
  { name: "간장 찜닭", category: "메인요리", price: 13900, ingredients: "닭고기, 감자, 당근, 당면, 간장", allergens: ["닭고기", "대두", "밀"], tags: ["아이반찬", "든든", "손님상"], spice_level: 0, shelf_life_days: 2, description: "닭과 감자를 달짝지근한 간장 양념에 푹 졸였어요. 맵지 않아 아이들도 좋아해요." },
  { name: "고등어 무조림", category: "메인요리", price: 10900, ingredients: "고등어, 무, 고춧가루, 간장", allergens: ["고등어", "대두", "밀"], tags: ["생선", "밥도둑"], spice_level: 1, shelf_life_days: 2, description: "양념이 푹 밴 무와 고등어를 함께 졸였어요. 무 한 조각에 밥 한 숟갈." },
  { name: "시금치 나물", category: "밑반찬", price: 4500, ingredients: "시금치, 참기름, 깨, 국간장", allergens: ["대두"], tags: ["아이반찬", "채소", "저염"], spice_level: 0, shelf_life_days: 3, description: "제철 시금치를 살짝 데쳐 참기름과 깨로 고소하게 무쳤어요." },
  { name: "멸치 아몬드볶음", category: "마른반찬", price: 5500, ingredients: "잔멸치, 아몬드, 올리고당, 간장", allergens: ["대두", "밀"], tags: ["아이반찬", "칼슘", "저장반찬", "도시락"], spice_level: 0, shelf_life_days: 7, description: "바삭한 잔멸치와 고소한 아몬드를 달콤하게 볶았어요. 오래 두고 먹기 좋아요." },
  { name: "진미채 고추장무침", category: "마른반찬", price: 5900, ingredients: "진미채(오징어), 고추장, 마요네즈", allergens: ["오징어", "대두", "밀", "달걀"], tags: ["도시락", "저장반찬"], spice_level: 1, shelf_life_days: 7, description: "부드럽게 불린 진미채를 매콤달콤하게 무쳤어요." },
  { name: "새콤 무생채", category: "밑반찬", price: 4500, ingredients: "무, 고춧가루, 식초, 설탕", allergens: [], tags: ["채소", "입맛돋움"], spice_level: 1, shelf_life_days: 4, description: "아삭한 무를 새콤달콤하게 무쳐 비빔밥에 넣어도 좋아요." },
  { name: "감자채볶음", category: "밑반찬", price: 4900, ingredients: "감자, 당근, 양파, 소금", allergens: [], tags: ["아이반찬", "도시락", "담백"], spice_level: 0, shelf_life_days: 3, description: "가늘게 채 썬 감자를 포슬포슬하게 볶았어요. 아이들이 제일 좋아하는 반찬." },
  { name: "아이 계란말이", category: "아이반찬", price: 5500, ingredients: "달걀, 당근, 쪽파, 우유", allergens: ["달걀", "우유"], tags: ["아이반찬", "도시락"], spice_level: 0, shelf_life_days: 2, description: "채소를 잘게 다져 넣고 도톰하게 말았어요. 촉촉하고 부드러워요." },
  { name: "안매운 두부조림", category: "아이반찬", price: 5000, ingredients: "두부, 간장, 올리고당, 참기름", allergens: ["대두", "밀"], tags: ["아이반찬", "단백질"], spice_level: 0, shelf_life_days: 3, description: "고춧가루 없이 간장으로만 달큰하게 졸인 아이용 두부조림이에요." },
  { name: "3일 든든 반찬 세트", category: "주간 세트", price: 29900, ingredients: "소고기 장조림, 멸치볶음, 시금치나물, 소고기 뭇국", allergens: ["쇠고기", "달걀", "대두", "밀"], tags: ["세트", "3일치", "아이반찬"], spice_level: 0, shelf_life_days: 3, description: "국 하나와 반찬 셋으로 3일 동안 든든한 집밥을 차릴 수 있게 구성했어요." },
  { name: "1주일 집밥 세트", category: "주간 세트", price: 49900, ingredients: "제육볶음, 된장찌개, 진미채, 무생채, 감자채볶음", allergens: ["돼지고기", "대두", "밀", "오징어", "달걀"], tags: ["세트", "1주일"], spice_level: 2, shelf_life_days: 4, description: "메인·국·밑반찬을 골고루 담아 일주일 식탁 고민을 덜어드려요." },
];

async function clean() {
  const names = MENUS.map((m) => m.name);
  const r = await sql`DELETE FROM menus WHERE name = ANY(${names}::text[]) AND image_url IS NULL RETURNING id`;
  console.log(`✔ 샘플 메뉴 ${r.length}개 삭제`);
}

async function seed() {
  let added = 0;
  for (const m of MENUS) {
    const exists = await sql`SELECT 1 FROM menus WHERE name = ${m.name}`;
    if (exists.length) continue;
    const vec = `[${(await createEmbedding(menuEmbeddingText(m))).join(",")}]`;
    await sql`
      INSERT INTO menus (name, category, price, ingredients, allergens, tags, spice_level, shelf_life_days, description, embedding)
      VALUES (${m.name}, ${m.category}, ${m.price}, ${m.ingredients}, ${m.allergens}, ${m.tags},
              ${m.spice_level}, ${m.shelf_life_days}, ${m.description}, ${vec}::vector)
    `;
    added++;
  }
  console.log(`✔ 샘플 메뉴 ${added}개 추가 (임베딩 포함)`);
}

(process.argv.includes("--clean") ? clean() : seed()).catch((e) => {
  console.error("✖", e.message);
  process.exit(1);
});
