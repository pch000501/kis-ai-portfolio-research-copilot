import type { DailyBar } from "@/types/kis-domain";
import { calculate20DayAvgVolume } from "./average-volume";
import type { RuleOutcome } from "./types";

const LIQUIDITY_RATIO_THRESHOLD_PCT = 50;

export interface LiquidityInput {
  estimatedOrderQuantity: number | null;
  /** 최신순 일봉 목록. 20일 평균 거래량 계산에 사용된다. */
  dailyBars: readonly DailyBar[];
}

/** RULE-LIQUIDITY. */
export function evaluateLiquidity(input: LiquidityInput): RuleOutcome {
  const avgVolume = calculate20DayAvgVolume(input.dailyBars);
  if (input.estimatedOrderQuantity === null || avgVolume === null || avgVolume <= 0) {
    return {
      resultStatus: "INSUFFICIENT_DATA",
      reasonCode: "MISSING_LIQUIDITY_INPUT",
      detail: "예상 주문수량 또는 20일 평균 거래량을 계산할 수 없음",
    };
  }

  const ratioPct = (input.estimatedOrderQuantity / avgVolume) * 100;
  if (ratioPct > LIQUIDITY_RATIO_THRESHOLD_PCT) {
    return {
      resultStatus: "WARNING",
      reasonCode: "LOW_LIQUIDITY",
      detail: `예상 주문수량이 20일 평균 거래량의 ${ratioPct.toFixed(1)}% (임계값 ${LIQUIDITY_RATIO_THRESHOLD_PCT}% 초과)`,
    };
  }

  return {
    resultStatus: "CANDIDATE",
    reasonCode: null,
    detail: `예상 주문수량이 20일 평균 거래량의 ${ratioPct.toFixed(1)}% (임계값 이내)`,
  };
}
