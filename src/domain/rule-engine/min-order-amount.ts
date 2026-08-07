import type { RuleOutcome } from "./types";

const MIN_ORDER_AMOUNT_PCT = 2;

export interface MinOrderAmountInput {
  estimatedOrderAmountKRW: number | null;
  totalMarketValueKRW: number | null;
}

/** RULE-MIN-ORDER-AMOUNT. 총 평가금액이 0/누락이면 비율을 계산할 수 없어 INSUFFICIENT_DATA. */
export function evaluateMinOrderAmount(input: MinOrderAmountInput): RuleOutcome {
  const { estimatedOrderAmountKRW, totalMarketValueKRW } = input;
  if (estimatedOrderAmountKRW === null || totalMarketValueKRW === null || totalMarketValueKRW <= 0) {
    return {
      resultStatus: "INSUFFICIENT_DATA",
      reasonCode: "MISSING_ORDER_AMOUNT_INPUT",
      detail: "예상 주문금액 또는 총 평가금액이 없어 판정할 수 없음",
    };
  }

  const pct = (estimatedOrderAmountKRW / totalMarketValueKRW) * 100;
  if (pct < MIN_ORDER_AMOUNT_PCT) {
    return {
      resultStatus: "HOLD",
      reasonCode: "BELOW_MIN_ORDER_AMOUNT",
      detail: `예상 주문금액이 총 평가금액의 ${pct.toFixed(2)}% (최소 기준 ${MIN_ORDER_AMOUNT_PCT}% 미만)`,
    };
  }

  return {
    resultStatus: "CANDIDATE",
    reasonCode: null,
    detail: `예상 주문금액이 총 평가금액의 ${pct.toFixed(2)}% (최소 기준 이상)`,
  };
}
