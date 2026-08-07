import { describe, expect, it } from "vitest";
import { evaluateDailyVolatility } from "@/domain/rule-engine/daily-volatility";

describe("evaluateDailyVolatility", () => {
  it("등락률이 없으면 INSUFFICIENT_DATA", () => {
    const result = evaluateDailyVolatility({ changeRate: null });
    expect(result.resultStatus).toBe("INSUFFICIENT_DATA");
  });

  it("하락 3% 이상이면 WARNING", () => {
    const result = evaluateDailyVolatility({ changeRate: -3.5 });
    expect(result.resultStatus).toBe("WARNING");
  });

  it("상승 3% 이상이면 WARNING (양방향 급변동)", () => {
    const result = evaluateDailyVolatility({ changeRate: 4.1 });
    expect(result.resultStatus).toBe("WARNING");
  });

  it("3% 미만이면 CANDIDATE", () => {
    const result = evaluateDailyVolatility({ changeRate: 1.2 });
    expect(result.resultStatus).toBe("CANDIDATE");
  });
});
