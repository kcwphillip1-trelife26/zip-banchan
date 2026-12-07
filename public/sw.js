/*
 * 집반찬 서비스 워커 (PWA 설치용 · 최소 구성)
 * - 개인정보가 담긴 페이지(마이페이지·주문·관리자)를 캐시하지 않도록, 아무 것도 저장하지 않고 네트워크로 그대로 보냄
 * - 인터넷이 끊긴 상태에서 화면을 열 때만 간단한 "오프라인" 안내를 보여줌
 * - 관리자 휴대폰 주문 알림(Web Push): push 를 받으면 알림바에 표시, 누르면 관리자 화면을 엶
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

/* ---------------- 관리자 휴대폰 주문 알림 (Web Push) ---------------- */

/*
 * 휴대폰이 잠겨 있거나 앱·브라우저가 닫혀 있어도, 푸시가 오면 OS 가 이 서비스 워커를 깨워 이 코드를 실행함.
 * 반드시 event.waitUntil(showNotification) 으로 알림을 띄워야 함
 *  - 알림 없이 끝나면 크롬은 "백그라운드에서 업데이트됨" 같은 기본 알림을 띄우고,
 *    아이폰은 몇 번 반복되면 푸시 구독 자체를 끊어 버림 → 어떤 경우에도 알림을 하나는 띄움
 */
self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    try {
      data = { body: event.data ? event.data.text() : "" };
    } catch {
      data = {};
    }
  }
  const title = data.title || "🛎️ 집반찬 새 주문 도착!";
  // 관리자 화면 안의 주소만 열도록 제한 (다른 사이트로 이동시키는 알림 방지)
  const url = typeof data.url === "string" && data.url.startsWith("/admin") ? data.url : "/admin";
  const options = {
    body: data.body || "새 주문이 들어왔어요. 눌러서 확인해 주세요.",
    icon: "/admin/icon", // 알림 왼쪽 큰 아이콘 (관리자 앱 아이콘, /admin/icon/192 로 연결됨)
    badge: "/admin/push-badge", // 안드로이드 상태바·잠금화면 작은 아이콘 (투명 배경 흰 종)
    tag: "order-" + Date.now(), // 주문마다 새 알림 (앞 알림을 덮어쓰지 않음)
    renotify: true, // 매번 소리·진동
    requireInteraction: true, // 사장님이 확인할 때까지 알림 유지
    silent: false, // 휴대폰 기본 알림음 사용 (웹 알림은 소리 파일을 따로 지정할 수 없음)
    vibrate: [400, 150, 400, 150, 400],
    timestamp: Date.now(),
    lang: "ko",
    dir: "ltr",
    data: { url },
  };
  event.waitUntil(
    self.registration.showNotification(title, options).catch(() =>
      // 일부 옵션을 지원하지 않는 브라우저 → 최소 옵션으로 다시 시도
      self.registration.showNotification(title, { body: options.body, icon: options.icon, data: options.data }),
    ),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  // 관리자 앱 범위(/admin) 안의 주소 → 관리자 앱이 설치돼 있으면 그 앱으로 열림
  const url = new URL(event.notification.data?.url || "/admin", self.location.origin).href;
  event.waitUntil(
    (async () => {
      const all = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      // 이미 열린 관리자 화면(앱)이 있으면 그 창을 앞으로 + 주문 관리로 이동
      const admin = all.find((c) => new URL(c.url).pathname.startsWith("/admin"));
      if (admin) {
        await admin.focus();
        if ("navigate" in admin) return admin.navigate(url).catch(() => undefined);
        return undefined;
      }
      return self.clients.openWindow(url);
    })(),
  );
});
