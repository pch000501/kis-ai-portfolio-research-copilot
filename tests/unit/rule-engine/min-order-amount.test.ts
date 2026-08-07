import { describe, expect, it } from "vitest";
import { evaluateMinOrderAmount } from "@/domain/rule-engine/min-order-amount";

describe("evaluateMinOrderAmount", () => {
  it("총 평가금액이 0이면 INSUFFICIENT_DATA (0으로 나누지 않음)", () => {
    const result = evaluateMinOrderAmount({ estimatedOrderAmountKRW: 100_000, totalMarketValueKRW: 0 });
    expect(result.resultStatus).toBe("INSUFFICIENT_DATA");
  });

  it("예상 주문금액이 없으면 INSUFFICIENT_DATA", () => {
    const result = evaluateMinOrderAmount({ estimatedOrderAmountKRW: null, totalMarketValueKRW: 10_000_000 });
    expect(result.resultStatus).toBe("INSUFFICIENT_DATA");
  });

  it("주문금액이 총액의 2% 미만이면 HOLD", () => {
    const result = evaluateMinOrderAmount({ estimatedOrderAmountKRW: 100_000, totalMarketValueKRW: 10_000_000 });
    expect(result.resultStatus).toBe("HOLD");
  });

  it("주문금액이 총액의 2% 이상이면 CANDIDATE", () => {
    const result = evaluateMinOrderAmount({ estimatedOrderAmountKRW: 200_000, totalMarketValueKRW: 10_000_000 });
    expect(result.resultStatus).toBe("CANDIDATE");
  });
});
