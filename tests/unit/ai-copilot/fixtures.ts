import type { CandidateEvaluationResult, RuleResultStatus } from "@/types/rule-engine";
import type { PortfolioSnapshot } from "@/types/portfolio";

const T1 = "2026-08-07T00:00:00.000Z";

export function completeSnapshot(overrides: Partial<PortfolioSnapshot> = {}): PortfolioSnapshot {
  return {
    domesticStock: { valueKRW: 4_000_000, complete: true },
    overseasStock: { valueKRW: 3_000_000, complete: true },
    cash: { valueKRW: 3_000_000, complete: true },
    totalMarketValueKRW: 10_000_000,
    domesticWeight: 0.4,
    overseasWeight: 0.3,
    cashWeight: 0.3,
    dailyReturn: null,
    cumulativeReturn: null,
    maxDrawdown: null,
    inputDataAsOf: T1,
    calculatedAt: T1,
    dataCompleteness: "COMPLETE",
    ...overrides,
  };
}

export function insufficientSnapshot(): PortfolioSnapshot {
  return {
    domesticStock: { valueKRW: 0, complete: true },
    overseasStock: { valueKRW: 0, complete: true },
    cash: { valueKRW: 0, complete: true },
    totalMarketValueKRW: 0,
    domesticWeight: null,
    overseasWeight: null,
    cashWeight: null,
    dailyReturn: null,
    cumulativeReturn: null,
    maxDrawdown: null,
    inputDataAsOf: T1,
    calculatedAt: T1,
    dataCompleteness: "INSUFFICIENT",
  };
}

export function candidateEvaluation(
  symbol: string,
  overallStatus: RuleResultStatus,
  internalMarket = "KR_EQUITY",
): CandidateEvaluationResult {
  return {
    internalMarket,
    symbol,
    evaluations: [
      {
        evaluationId: `RULE-WEIGHT-DEVIATION@0.1-hypothesis:${internalMarket}:${symbol}:${T1}`,
        ruleId: "RULE-WEIGHT-DEVIATION",
        ruleVersion: "0.1-hypothesis",
        internalMarket,
        symbol,
        resultStatus: overallStatus,
        reasonCode: null,
        detail: "test",
        evaluatedAt: T1,
      },
    ],
    overallStatus,
  };
}
