import type { RuleOutcome } from "./types";

const DEVIATION_THRESHOLD_PCT = 5;

export interface WeightDeviationInput {
  currentWeight: number | null;
  targetWeight: number | null;
}

/**
 * RULE-WEIGHT-DEVIATION. 목표 비중은 아직 미확정(docs/01 4장)이므로 targetWeight가 없으면
 * INSUFFICIENT_DATA를 반환한다 — 0%로 가정하지 않는다.
 */
export function evaluateWeightDeviation(input: WeightDeviationInput): RuleOutcome {
  const { currentWeight, targetWeight } = input;
  if (currentWeight === null || targetWeight === null) {
    return {
      resultStatus: "INSUFFICIENT_DATA",
      reasonCode: "MISSING_WEIGHT_INPUT",
      detail: "현재 비중 또는 목표 비중이 없어 판정할 수 없음 (목표 비중은 아직 미확정)",
    };
  }

  const deviationPct = Math.abs(currentWeight - targetWeight) * 100;
  if (deviationPct >= DEVIATION_THRESHOLD_PCT) {
    return {
      resultStatus: "CANDIDATE",
      reasonCode: null,
      detail: `비중 이탈 ${deviationPct.toFixed(2)}%p (임계값 ${DEVIATION_THRESHOLD_PCT}%p 이상)`,
    };
  }

  return {
    resultStatus: "HOLD",
    reasonCode: "WEIGHT_DEVIATION_BELOW_THRESHOLD",
    detail: `비중 이탈 ${deviationPct.toFixed(2)}%p (임계값 ${DEVIATION_THRESHOLD_PCT}%p 미만)`,
  };
}
