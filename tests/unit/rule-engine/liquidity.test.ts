import { describe, expect, it } from "vitest";
import { evaluateLiquidity } from "@/domain/rule-engine/liquidity";
import type { DailyBar } from "@/types/kis-domain";

function bar(volume: number | null): DailyBar {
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
    dataStatus: "OK",
    source: "test",
    sourceTrId: "test",
  };
}

const twentyBars = (volume: number) => Array.from({ length: 20 }, () => bar(volume));

describe("evaluateLiquidity", () => {
  it("20일 평균 거래량을 계산할 수 없으면 INSUFFICIENT_DATA", () => {
    const result = evaluateLiquidity({ estimatedOrderQuantity: 100, dailyBars: [] });
    expect(result.resultStatus).toBe("INSUFFICIENT_DATA");
  });

  it("예상 주문수량이 없으면 INSUFFICIENT_DATA", () => {
    const result = evaluateLiquidity({ estimatedOrderQuantity: null, dailyBars: twentyBars(1000) });
    expect(result.resultStatus).toBe("INSUFFICIENT_DATA");
  });

  it("주문수량이 20일 평균 거래량의 50% 초과면 WARNING", () => {
    const result = evaluateLiquidity({ estimatedOrderQuantity: 600, dailyBars: twentyBars(1000) });
    expect(result.resultStatus).toBe("WARNING");
  });

  it("주문수량이 20일 평균 거래량의 50% 이내면 CANDIDATE", () => {
    const result = evaluateLiquidity({ estimatedOrderQuantity: 400, dailyBars: twentyBars(1000) });
    expect(result.resultStatus).toBe("CANDIDATE");
  });
});
