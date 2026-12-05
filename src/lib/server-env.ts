import "server-only";

/**
 * 서버 전용 환경변수 접근자.
 * "server-only" 덕분에 이 파일을 클라이언트 컴포넌트에서 import 하면 빌드가 실패합니다.
 * → NEXT_PUBLIC_ 이 아닌 비밀 키가 브라우저 번들에 섞일 수 없습니다.
 */
function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`환경변수 ${name} 이(가) 설정되지 않았습니다.`);
  return value;
}

export const serverEnv = {
  databaseUrl: () => required("DATABASE_URL"),
  adminId: () => required("ADMIN_ID"),
  adminPassword: () => required("ADMIN_PASSWORD"),
  openaiApiKey: () => required("OPENAI_API_KEY"),
  naverApiHubClientId: () => required("NAVER_API_HUB_CLIENT_ID"),
  naverApiHubClientSecret: () => required("NAVER_API_HUB_CLIENT_SECRET"),
  naverMapsClientId: () => required("NAVER_MAPS_CLIENT_ID"),
  naverMapsClientSecret: () => required("NAVER_MAPS_CLIENT_SECRET"),
  kakaoRestApiKey: () => required("KAKAO_REST_API_KEY"),
  dataGoKrApiKey: () => required("DATA_GO_KR_API_KEY"),
  seoulApiKey: () => required("SEOUL_API_KEY"),
  tossSecretKey: () => required("TOSS_SECRET_KEY"),
  userSessionSecret: () => required("USER_SESSION_SECRET"),
};
