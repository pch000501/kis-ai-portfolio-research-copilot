import { describe, expect, it } from "vitest";
import { evaluateCandidate } from "@/domain/rule-engine/evaluate-candidate";
import type { DailyBar } from "@/types/kis-domain";

const EVALUATED_AT = "2026-08-07T00:00:00.000Z";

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
    retrievedAt: EVALUATED_AT,
    dataStatus: "OK",
    source: "test",
    sourceTrId: "test",
  };
}

const twentyBars = (volume: number) => Array.from({ length: 20 }, () => bar(volume));

describe("evaluateCandidate", () => {
  it("목표 비중과 최대낙폭이 미확정인 현재 상태에서는 항상 5개 규칙을 모두 기록하고, 두 규칙은 INSUFFICIENT_DATA로 최종 상태에 반영된다", () => {
    const result = evaluateCandidate({
      internalMarket: "KR_EQUITY",
      symbol: "005930",
      currentWeight: 0.4,
      targetWeight: null, // 목표 비중 미확정 (docs/01 4장)
      estimatedOrderAmountKRW: 500_000,
      estimatedOrderQuantity: 100,
      totalMarketValueKRW: 10_000_000,
      changeRate: 1.0,
      dailyBars: twentyBars(1000),
      maxDrawdownPct: null, // 계산 정책 미확정 (FR-03 AC)
      evaluatedAt: EVALUATED_AT,
    });

    expect(result.evaluations).toHaveLength(5);
    expect(result.evaluations.map((e) => e.ruleId)).toEqual([
      "RULE-WEIGHT-DEVIATION",
      "RULE-MIN-ORDER-AMOUNT",
      "RULE-DAILY-VOLATILITY",
      "RULE-LIQUIDITY",
      "RULE-MAX-DRAWDOWN",
    ]);
    expect(result.overallStatus).toBe("INSUFFICIENT_DATA");
  });

  it("모든 입력이 갖춰지고 임계값을 넘지 않으면 CANDIDATE로 집계된다", () => {
    const result = evaluateCandidate({
      internalMarket: "KR_EQUITY",
      symbol: "005930",
      currentWeight: 0.4,
      targetWeight: 0.3,
      estimatedOrderAmountKRW: 500_000,
      estimatedOrderQuantity: 100,
      totalMarketValueKRW: 10_000_000,
      changeRate: 1.0,
      dailyBars: twentyBars(1000),
      maxDrawdownPct: -3,
      evaluatedAt: EVALUATED_AT,
    });

    expect(result.overallStatus).toBe("CANDIDATE");
  });

  it("규칙 하나라도 BLOCKED면 다른 규칙이 CANDIDATE여도 최종 BLOCKED", () => {
    const result = evaluateCandidate({
      internalMarket: "KR_EQUITY",
      symbol: "005930",
      currentWeight: 0.4,
      targetWeight: 0.3,
      estimatedOrderAmountKRW: 500_000,
      estimatedOrderQuantity: 100,
      totalMarketValueKRW: 10_000_000,
      changeRate: 1.0,
      dailyBars: twentyBars(1000),
      maxDrawdownPct: -12, // 차단 임계값 이하
      evaluatedAt: EVALUATED_AT,
    });

    expect(result.overallStatus).toBe("BLOCKED");
  });

  it("evaluationId는 ruleId/version/시각을 포함해 같은 입력이면 항상 같다 (재현성, PM_GUIDE 10.3)", () => {
    const buildInput = () => ({
      internalMarket: "KR_EQUITY",
      symbol: "005930",
      currentWeight: 0.4,
      targetWeight: 0.3,
      estimatedOrderAmountKRW: 500_000,
      estimatedOrderQuantity: 100,
      totalMarketValueKRW: 10_000_000,
      changeRate: 1.0,
      dailyBars: twentyBars(1000),
      maxDrawdownPct: -3,
      evaluatedAt: EVALUATED_AT,
    });

    const first = evaluateCandidate(buildInput());
    const second = evaluateCandidate(buildInput());
    expect(first).toEqual(second);
  });
});
