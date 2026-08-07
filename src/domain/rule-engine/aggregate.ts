import type { RuleEvaluation, RuleResultStatus } from "@/types/rule-engine";

/** 가장 보수적인(위험한) 상태가 이긴다 — AI/규칙 충돌 시 보류 우선 원칙(PM_GUIDE 10.3)과 동일한 방향. */
const PRIORITY: Record<RuleResultStatus, number> = {
  BLOCKED: 4,
  INSUFFICIENT_DATA: 3,
  HOLD: 2,
  WARNING: 1,
  CANDIDATE: 0,
};

/** 여러 규칙 판정 중 가장 보수적인 상태를 최종 상태로 집계한다. */
export function aggregateRuleResults(evaluations: readonly RuleEvaluation[]): RuleResultStatus {
  if (evaluations.length === 0) return "INSUFFICIENT_DATA";
  return evaluations.reduce<RuleResultStatus>(
    (worst, e) => (PRIORITY[e.resultStatus] > PRIORITY[worst] ? e.resultStatus : worst),
    "CANDIDATE",
  );
}
