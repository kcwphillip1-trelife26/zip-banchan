/*
 * 집반찬 서비스 워커 (PWA 설치용 · 최소 구성)
 * - 개인정보가 담긴 페이지(마이페이지·주문·관리자)를 캐시하지 않도록, 아무 것도 저장하지 않고 네트워크로 그대로 보냄
 * - 인터넷이 끊긴 상태에서 화면을 열 때만 간단한 "오프라인" 안내를 보여줌
 */
const OFFLINE_HTML = `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>집반찬 · 오프라인</title><style>body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;font-family:system-ui,sans-serif;background:#fffaf5;color:#2b2b2b;text-align:center;padding:24px}
.b{font-size:56px}.t{font-size:20px;font-weight:800;margin:12px 0 6px}.s{color:#777;font-size:14px}button{margin-top:20px;border:0;border-radius:999px;background:#ea580c;color:#fff;font-weight:800;padding:12px 22px;font-size:15px}</style></head>
<body><div><div class="b">🍱</div><div class="t">인터넷 연결이 끊겼어요</div><div class="s">연결되면 다시 시도해 주세요.</div><button onclick="location.reload()">다시 시도</button></div></body></html>`;

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("fetch", (event) => {
  if (event.request.mode !== "navigate") return; // 이미지·API 등은 브라우저 기본 동작 그대로
  event.respondWith(
    fetch(event.request).catch(
      () => new Response(OFFLINE_HTML, { status: 503, headers: { "Content-Type": "text/html; charset=utf-8" } }),
    ),
  );
});
