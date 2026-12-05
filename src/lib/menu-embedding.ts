/** 메뉴 → 임베딩용 텍스트. 관리자 저장과 샘플 데이터가 같은 형식을 쓰도록 한 곳에서 관리 */
export function menuEmbeddingText(m: {
  name: string;
  category: string;
  ingredients: string;
  tags: string[];
  allergens: string[];
  spice_level: number;
  shelf_life_days: number;
  description: string;
}) {
  const spice = ["안 매움", "약간 매콤", "보통 매움", "아주 매움"][m.spice_level] ?? "";
  return [
    `메뉴: ${m.name}`,
    `카테고리: ${m.category}`,
    `주재료: ${m.ingredients}`,
    `태그: ${m.tags.join(", ")}`,
    `알레르기: ${m.allergens.join(", ") || "없음"}`,
    `맵기: ${spice}`,
    `냉장 보관: ${m.shelf_life_days}일`,
    `설명: ${m.description}`,
  ].join("\n");
}
