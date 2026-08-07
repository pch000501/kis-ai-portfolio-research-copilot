import type { RuleOutcome } from "./types";

const DAILY_VOLATILITY_THRESHOLD_PCT = 3;

export interface DailyVolatilityInput {
  /** 당일 등락률(%). 예: -3.2 */
  changeRate: number | null;
}

/** RULE-DAILY-VOLATILITY. */
export function evaluateDailyVolatility(input: DailyVolatilityInput): RuleOutcome {
  if (input.changeRate === null) {
    return {
      resultStatus: "INSUFFICIENT_DATA",
      reasonCode: "MISSING_CHANGE_RATE",
      detail: "당일 등락률 데이터 없음",
    };
  }

  const abs = Math.abs(input.changeRate);
  if (abs >= DAILY_VOLATILITY_THRESHOLD_PCT) {
    return {
      resultStatus: "WARNING",
      reasonCode: "HIGH_DAILY_VOLATILITY",
      detail: `당일 등락률 ${input.changeRate.toFixed(2)}% (임계값 ±${DAILY_VOLATILITY_THRESHOLD_PCT}% 이상)`,
    };
  }

  return {
    resultStatus: "CANDIDATE",
    reasonCode: null,
    detail: `당일 등락률 ${input.changeRate.toFixed(2)}% (임계값 이내)`,
  };
}
