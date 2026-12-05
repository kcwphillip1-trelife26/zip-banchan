import "server-only";
import { DELIVERY_HUB } from "./delivery";

/**
 * 기상청 단기예보(getVilageFcst) → 배송일 새벽 06~09시 날씨 요약.
 * 실패해도 예외를 던지지 않고 { ok:false } 를 돌려줘서 화면이 깨지지 않게 합니다.
 */

export type DawnWeather = {
  ok: boolean;
  date?: string; // YYYY-MM-DD
  minTemp?: number;
  maxPop?: number; // 강수확률 %
  rain?: boolean;
  snow?: boolean;
  alerts: { type: "cold" | "rain" | "snow"; message: string }[];
};

/** 위경도 → 기상청 격자(nx, ny) (기상청 공식 LCC 변환식) */
function toGrid(lat: number, lon: number) {
  const RE = 6371.00877, GRID = 5.0, SLAT1 = 30.0, SLAT2 = 60.0, OLON = 126.0, OLAT = 38.0, XO = 43, YO = 136;
  const DEG = Math.PI / 180;
  const re = RE / GRID, slat1 = SLAT1 * DEG, slat2 = SLAT2 * DEG, olon = OLON * DEG, olat = OLAT * DEG;
  let sn = Math.tan(Math.PI * 0.25 + slat2 * 0.5) / Math.tan(Math.PI * 0.25 + slat1 * 0.5);
  sn = Math.log(Math.cos(slat1) / Math.cos(slat2)) / Math.log(sn);
  let sf = Math.tan(Math.PI * 0.25 + slat1 * 0.5);
  sf = (Math.pow(sf, sn) * Math.cos(slat1)) / sn;
  const ro = (re * sf) / Math.pow(Math.tan(Math.PI * 0.25 + olat * 0.5), sn);
  const ra = (re * sf) / Math.pow(Math.tan(Math.PI * 0.25 + lat * DEG * 0.5), sn);
  let theta = lon * DEG - olon;
  if (theta > Math.PI) theta -= 2 * Math.PI;
  if (theta < -Math.PI) theta += 2 * Math.PI;
  theta *= sn;
  return { nx: Math.floor(ra * Math.sin(theta) + XO + 0.5), ny: Math.floor(ro - ra * Math.cos(theta) + YO + 0.5) };
}

/** 가장 최근 발표 시각 (02,05,08,11,14,17,20,23시 + 발표 후 15분 여유) */
function latestBaseTime(nowMs: number) {
  const kst = new Date(nowMs + 9 * 3600_000 - 15 * 60_000);
  const hours = [23, 20, 17, 14, 11, 8, 5, 2];
  const h = kst.getUTCHours();
  const base = hours.find((x) => x <= h);
  if (base === undefined) {
    const prev = new Date(kst.getTime() - 24 * 3600_000);
    return { date: prev.toISOString().slice(0, 10).replaceAll("-", ""), time: "2300" };
  }
  return { date: kst.toISOString().slice(0, 10).replaceAll("-", ""), time: `${String(base).padStart(2, "0")}00` };
}

type FcstItem = { category: string; fcstDate: string; fcstTime: string; fcstValue: string };

export async function getDawnWeather(deliveryDate: string): Promise<DawnWeather> {
  const key = process.env.DATA_GO_KR_API_KEY;
  if (!key) return { ok: false, alerts: [] };

  try {
    const { nx, ny } = toGrid(DELIVERY_HUB.lat, DELIVERY_HUB.lon);
    const base = latestBaseTime(Date.now());
    // 포털에서 받은 키가 이미 인코딩된 형태(%2B 등)면 그대로, 아니면 인코딩
    const serviceKey = /%[0-9A-Fa-f]{2}/.test(key) ? key : encodeURIComponent(key);
    const url =
      `https://apis.data.go.kr/1360000/VilageFcstInfoService_2.0/getVilageFcst?serviceKey=${serviceKey}` +
      `&pageNo=1&numOfRows=1000&dataType=JSON&base_date=${base.date}&base_time=${base.time}&nx=${nx}&ny=${ny}`;

    const res = await fetch(url, { signal: AbortSignal.timeout(6000), next: { revalidate: 1800 } });
    const text = await res.text();
    if (!res.ok || !text.trim().startsWith("{")) {
      console.error("[weather] 응답 오류", res.status, text.slice(0, 120).replace(key, "***"));
      return { ok: false, alerts: [] };
    }
    const json = JSON.parse(text);
    if (json?.response?.header?.resultCode !== "00") {
      console.error("[weather] resultCode", json?.response?.header?.resultCode, json?.response?.header?.resultMsg);
      return { ok: false, alerts: [] };
    }

    const ymd = deliveryDate.replaceAll("-", "");
    const items = (json.response.body.items.item as FcstItem[]).filter(
      (i) => i.fcstDate === ymd && ["0600", "0700", "0800", "0900"].includes(i.fcstTime)
    );
    if (items.length === 0) return { ok: false, date: deliveryDate, alerts: [] };

    const nums = (cat: string) => items.filter((i) => i.category === cat).map((i) => Number(i.fcstValue)).filter(Number.isFinite);
    const temps = nums("TMP");
    const pty = nums("PTY"); // 0 없음, 1 비, 2 비/눈, 3 눈, 4 소나기
    const pops = nums("POP");
    const minTemp = temps.length ? Math.min(...temps) : undefined;
    const maxPop = pops.length ? Math.max(...pops) : undefined;
    const snow = pty.some((p) => p === 2 || p === 3);
    const rain = pty.some((p) => p === 1 || p === 2 || p === 4) || (maxPop ?? 0) >= 60;

    const alerts: DawnWeather["alerts"] = [];
    if (minTemp !== undefined && minTemp <= 0) {
      alerts.push({
        type: "cold",
        message: `내일 새벽 기온이 낮습니다(최저 ${minTemp}°C). 보냉백을 문 앞에 미리 내어주세요.`,
      });
    }
    if (snow) {
      alerts.push({ type: "snow", message: "새벽에 눈 예보가 있어요. 배송이 조금 늦어질 수 있고, 보냉백을 눈이 닿지 않는 곳에 두어 주세요." });
    } else if (rain) {
      alerts.push({ type: "rain", message: `새벽에 비 예보가 있어요(강수확률 ${maxPop ?? "-"}%). 보냉백이 젖지 않는 곳에 두어 주세요.` });
    }

    return { ok: true, date: deliveryDate, minTemp, maxPop, rain, snow, alerts };
  } catch (err) {
    console.error("[weather] 실패:", err instanceof Error ? err.message : err);
    return { ok: false, alerts: [] };
  }
}
