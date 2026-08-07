import { describe, expect, it } from "vitest";
import { evaluateMaxDrawdown } from "@/domain/rule-engine/max-drawdown";

describe("evaluateMaxDrawdown", () => {
  it("최대낙폭이 없으면 INSUFFICIENT_DATA (계산 정책 미확정 상태의 정상 결과)", () => {
    const result = evaluateMaxDrawdown({ maxDrawdownPct: null });
    expect(result.resultStatus).toBe("INSUFFICIENT_DATA");
  });

  it("-10% 이하면 BLOCKED", () => {
    const result = evaluateMaxDrawdown({ maxDrawdownPct: -12 });
    expect(result.resultStatus).toBe("BLOCKED");
  });

  it("-7%~-10% 사이면 WARNING", () => {
    const result = evaluateMaxDrawdown({ maxDrawdownPct: -8 });
    expect(result.resultStatus).toBe("WARNING");
  });

  it("-7%보다 크면(덜 하락) CANDIDATE", () => {
    const result = evaluateMaxDrawdown({ maxDrawdownPct: -3 });
    expect(result.resultStatus).toBe("CANDIDATE");
  });
});
