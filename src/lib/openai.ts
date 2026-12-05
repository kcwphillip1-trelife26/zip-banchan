import "server-only";
import { serverEnv } from "./server-env";

const API = "https://api.openai.com/v1";
const VISION_MODEL = process.env.OPENAI_VISION_MODEL || "gpt-4.1-mini";
const EMBEDDING_MODEL = "text-embedding-3-small"; // 1536차원 → menus.embedding VECTOR(1536)

async function call<T>(path: string, body: unknown, timeoutMs: number): Promise<T> {
  const res = await fetch(`${API}${path}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${serverEnv.openaiApiKey()}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs),
    cache: "no-store",
  });
  if (!res.ok) {
    // 응답 본문에는 키가 들어있지 않지만, 너무 긴 내용은 잘라서 서버 로그에만 남깁니다.
    const detail = (await res.text()).slice(0, 300);
    console.error(`[openai] ${path} ${res.status}: ${detail}`);
    throw new Error(`OpenAI 요청 실패 (${res.status})`);
  }
  return res.json() as Promise<T>;
}

export type DishAnalysis = {
  name: string;
  category: string;
  ingredients: string;
  allergens: string[];
  spice_level: number;
  shelf_life_days: number;
  tags: string[];
  description: string;
  detail_description: string;
  storage_tips: string;
  cooking_tips: string;
};

const dishSchema = (categories: string[]) => ({
  type: "object",
  additionalProperties: false,
  required: ["name", "category", "ingredients", "allergens", "spice_level", "shelf_life_days", "tags", "description",
    "detail_description", "storage_tips", "cooking_tips"],
  properties: {
    name: { type: "string", description: "한국어 반찬 이름 (예: 소고기 장조림)" },
    category: { type: "string", enum: categories.length ? categories : ["기타"] },
    ingredients: { type: "string", description: "주재료를 쉼표로 구분 (예: 소고기, 메추리알, 간장)" },
    allergens: {
      type: "array",
      items: { type: "string" },
      description: "식약처 알레르기 유발 성분 중 해당 항목 (예: 대두, 밀, 쇠고기, 달걀, 우유)",
    },
    spice_level: { type: "integer", enum: [0, 1, 2, 3], description: "0 안매움, 1 약간, 2 보통, 3 매움" },
    shelf_life_days: { type: "integer", minimum: 1, maximum: 30, description: "냉장 보관 권장 일수" },
    tags: { type: "array", items: { type: "string" }, description: "추천 태그 2~5개 (예: 아이반찬, 도시락, 저염)" },
    description: {
      type: "string",
      description: "손님이 사고 싶어지는 따뜻하고 감성적인 2~3문장 설명. 과장된 효능 표현 금지.",
    },
    detail_description: {
      type: "string",
      description: "상세 페이지용 4~6문장: 맛과 식감, 만드는 방식, 잘 어울리는 상차림. 과장된 효능 표현 금지.",
    },
    storage_tips: { type: "string", description: "냉장 보관 방법과 주의점 1~2문장 (예: 받으신 날 냉장 보관, 덜어 드시기)" },
    cooking_tips: { type: "string", description: "데우는 법·더 맛있게 먹는 팁 1~2문장. 그대로 먹는 반찬이면 그렇게 안내" },
  },
});

type ChatMessage = { role: "system" | "user"; content: string | unknown[] };

/** JSON Schema(strict) 로 구조화된 답을 받는 공통 함수 */
export async function chatJson<T>(name: string, schema: object, messages: ChatMessage[], timeoutMs = 45_000): Promise<T> {
  type ChatResp = { choices: { message: { content: string | null; refusal?: string | null } }[] };
  const data = await call<ChatResp>(
    "/chat/completions",
    {
      model: VISION_MODEL,
      temperature: 0.4,
      response_format: { type: "json_schema", json_schema: { name, strict: true, schema } },
      messages,
    },
    timeoutMs
  );
  const msg = data.choices[0]?.message;
  if (!msg?.content) throw new Error(msg?.refusal || "AI 응답이 비어 있습니다.");
  return JSON.parse(msg.content) as T;
}

export async function analyzeDishImage(imageBase64: string, mimeType: string, categories: string[]): Promise<DishAnalysis> {
  return chatJson<DishAnalysis>("dish_analysis", dishSchema(categories), [
    {
      role: "system",
      content:
        "당신은 한국 수제 반찬 새벽배송 가게 '집반찬'의 메뉴 기획자입니다. " +
        "사진 속 음식을 보고 메뉴 정보를 한국어로 작성합니다. 사진에서 확실하지 않은 재료는 추측하지 말고 일반적인 조리법 기준으로 작성하세요.",
    },
    {
      role: "user",
      content: [
        { type: "text", text: "이 반찬 사진을 분석해서 메뉴 정보를 채워 주세요." },
        { type: "image_url", image_url: { url: `data:${mimeType};base64,${imageBase64}`, detail: "low" } },
      ],
    },
  ]);
}

export async function createEmbedding(text: string): Promise<number[]> {
  type EmbResp = { data: { embedding: number[] }[] };
  const data = await call<EmbResp>("/embeddings", { model: EMBEDDING_MODEL, input: text }, 20_000);
  const vec = data.data[0]?.embedding;
  if (!vec || vec.length !== 1536) throw new Error("임베딩 차원이 1536이 아닙니다.");
  return vec;
}
