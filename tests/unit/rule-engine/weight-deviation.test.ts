import { describe, expect, it } from "vitest";
import { evaluateWeightDeviation } from "@/domain/rule-engine/weight-deviation";

describe("evaluateWeightDeviation", () => {
  it("목표 비중이 없으면 INSUFFICIENT_DATA (0%로 가정하지 않음)", () => {
    const result = evaluateWeightDeviation({ currentWeight: 0.3, targetWeight: null });
    expect(result.resultStatus).toBe("INSUFFICIENT_DATA");
  });

  it("현재 비중이 없으면 INSUFFICIENT_DATA", () => {
    const result = evaluateWeightDeviation({ currentWeight: null, targetWeight: 0.3 });
    expect(result.resultStatus).toBe("INSUFFICIENT_DATA");
  });

  it("이탈이 임계값(5%p) 이상이면 CANDIDATE", () => {
    const result = evaluateWeightDeviation({ currentWeight: 0.4, targetWeight: 0.3 });
    expect(result.resultStatus).toBe("CANDIDATE");
  });

  it("이탈이 임계값과 사실상 같으면(부동소수점 오차 포함) CANDIDATE (경계값, 이상 포함)", () => {
    const result = evaluateWeightDeviation({ currentWeight: 0.55, targetWeight: 0.5 });
    expect(result.resultStatus).toBe("CANDIDATE");
  });

  it("이탈이 임계값 미만이면 HOLD", () => {
    const result = evaluateWeightDeviation({ currentWeight: 0.32, targetWeight: 0.3 });
    expect(result.resultStatus).toBe("HOLD");
  });
});
