import type { RuleResultStatus } from "@/types/rule-engine";

/** 개별 규칙 순수 함수의 반환값. 오케스트레이터가 ruleId/version/evaluatedAt을 붙여 RuleEvaluation으로 만든다. */
export interface RuleOutcome {
  resultStatus: RuleResultStatus;
  reasonCode: string | null;
  detail: string;
}
