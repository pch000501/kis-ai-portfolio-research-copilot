import { describe, expect, it } from "vitest";
import { aggregateRuleResults } from "@/domain/rule-engine/aggregate";
import type { RuleEvaluation, RuleResultStatus } from "@/types/rule-engine";

function evalWith(resultStatus: RuleResultStatus): RuleEvaluation {
  return {
    evaluationId: "test",
    ruleId: "RULE-TEST",
    ruleVersion: "0.1-hypothesis",
    internalMarket: "KR_EQUITY",
    symbol: "005930",
    resultStatus,
    reasonCode: null,
    detail: "test",
    evaluatedAt: "2026-08-07T00:00:00.000Z",
  };
}

describe("aggregateRuleResults", () => {
  it("평가가 없으면 INSUFFICIENT_DATA", () => {
    expect(aggregateRuleResults([])).toBe("INSUFFICIENT_DATA");
  });

  it("모두 CANDIDATE면 CANDIDATE", () => {
    expect(aggregateRuleResults([evalWith("CANDIDATE"), evalWith("CANDIDATE")])).toBe("CANDIDATE");
  });

  it("BLOCKED가 하나라도 있으면 BLOCKED가 최종 우선한다", () => {
    const result = aggregateRuleResults([
      evalWith("CANDIDATE"),
      evalWith("WARNING"),
      evalWith("BLOCKED"),
      evalWith("HOLD"),
    ]);
    expect(result).toBe("BLOCKED");
  });

  it("INSUFFICIENT_DATA는 HOLD/WARNING/CANDIDATE보다 보수적이다", () => {
    const result = aggregateRuleResults([evalWith("CANDIDATE"), evalWith("HOLD"), evalWith("INSUFFICIENT_DATA")]);
    expect(result).toBe("INSUFFICIENT_DATA");
  });
});
