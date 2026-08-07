import type { DailyBar } from "@/types/kis-domain";

const REQUIRED_DAYS = 20;

/**
 * 최근 20일 평균 거래량. dailyBars는 최신순(index 0 = 최신)이어야 한다
 * (KisGateway.get*DailyBars 반환 순서, scripts/gateway-smoke-test.ts 참고).
 * 20일치가 없거나 그중 하나라도 거래량이 MISSING/비정상이면 부분 데이터로 평균을 내지
 * 않고 null을 반환한다 — 누락값을 조용히 skew된 평균으로 대체하지 않는다.
 */
export function calculate20DayAvgVolume(dailyBars: readonly DailyBar[]): number | null {
  const recent = dailyBars.slice(0, REQUIRED_DAYS);
  if (recent.length < REQUIRED_DAYS) return null;
  if (recent.some((bar) => bar.volume === null || bar.dataStatus !== "OK")) return null;

  const sum = recent.reduce((acc, bar) => acc + (bar.volume as number), 0);
  return sum / REQUIRED_DAYS;
}
