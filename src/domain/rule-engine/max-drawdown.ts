import type { RuleOutcome } from "./types";

const WARN_THRESHOLD_PCT = -7;
const BLOCK_THRESHOLD_PCT = -10;

export interface MaxDrawdownInput {
  /** 최대낙폭(%). 예: -8.5 */
  maxDrawdownPct: number | null;
}

/**
 * RULE-MAX-DRAWDOWN. calculatePortfolioSnapshot()의 maxDrawdown은 계산 정책이
 * 미확정이라 항상 null이다(docs/01 FR-03 AC) — 이 규칙은 정책 확정 전까지 항상
 * INSUFFICIENT_DATA를 반환하는 것이 정상이며, 이는 값을 임의로 만들지 않는다는
 * 원칙을 지키는 것이다.
 */
export function evaluateMaxDrawdown(input: MaxDrawdownInput): RuleOutcome {
  if (input.maxDrawdownPct === null) {
    return {
      resultStatus: "INSUFFICIENT_DATA",
      reasonCode: "MISSING_MDD",
      detail: "최대낙폭 계산값 없음 (계산 정책 미확정, docs/01 FR-03 AC)",
    };
  }

  if (input.maxDrawdownPct <= BLOCK_THRESHOLD_PCT) {
    return {
      resultStatus: "BLOCKED",
      reasonCode: "MDD_BLOCK_THRESHOLD",
      detail: `최대낙폭 ${input.maxDrawdownPct.toFixed(2)}% (차단 임계값 ${BLOCK_THRESHOLD_PCT}% 이하)`,
    };
  }

  if (input.maxDrawdownPct <= WARN_THRESHOLD_PCT) {
    return {
      resultStatus: "WARNING",
      reasonCode: "MDD_WARN_THRESHOLD",
      detail: `최대낙폭 ${input.maxDrawdownPct.toFixed(2)}% (경고 임계값 ${WARN_THRESHOLD_PCT}% 이하)`,
    };
  }

  return {
    resultStatus: "CANDIDATE",
    reasonCode: null,
    detail: `최대낙폭 ${input.maxDrawdownPct.toFixed(2)}% (임계값 이내)`,
  };
}
