import { describe, expect, it } from "vitest";
import { calculate20DayAvgVolume } from "@/domain/rule-engine/average-volume";
import type { DailyBar } from "@/types/kis-domain";

function bar(volume: number | null, dataStatus: DailyBar["dataStatus"] = "OK"): DailyBar {
  return {
    internalMarket: "KR_EQUITY",
    symbol: "005930",
    tradingDate: "20260101",
    open: 100,
    high: 110,
    low: 90,
    close: 105,
    volume,
    retrievedAt: "2026-08-07T00:00:00.000Z",
    dataStatus,
    source: "test",
    sourceTrId: "test",
  };
}

describe("calculate20DayAvgVolume", () => {
  it("20일치 미만이면 null (부분 데이터로 평균 내지 않음)", () => {
    const bars = Array.from({ length: 19 }, () => bar(1000));
    expect(calculate20DayAvgVolume(bars)).toBeNull();
  });

  it("20일 중 하나라도 거래량이 MISSING이면 null", () => {
    const bars = [bar(null), ...Array.from({ length: 19 }, () => bar(1000))];
    expect(calculate20DayAvgVolume(bars)).toBeNull();
  });

  it("20일치 정상 데이터면 평균을 반환한다", () => {
    const bars = Array.from({ length: 20 }, () => bar(1000));
    expect(calculate20DayAvgVolume(bars)).toBe(1000);
  });

  it("21일치가 있어도 최신 20일만 사용한다", () => {
    const bars = [...Array.from({ length: 20 }, () => bar(1000)), bar(999_999)];
    expect(calculate20DayAvgVolume(bars)).toBe(1000);
  });
});
