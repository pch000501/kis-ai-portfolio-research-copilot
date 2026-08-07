/**
 * Rule Engine 타입 (docs/08 §5.2, §5.3 / PM_GUIDE.md 10장).
 *
 * Rule Engine은 포트폴리오 계산 결과와 검증된 시장 데이터를 입력받아 후보/경고/보류/
 * 차단/데이터부족 상태를 결정한다. AI는 이 결과를 수정할 수 없다(PM_GUIDE 10.3).
 */

export type RuleResultStatus = "CANDIDATE" | "WARNING" | "HOLD" | "BLOCKED" | "INSUFFICIENT_DATA";

export type RuleApprovalStatus = "HYPOTHESIS" | "APPROVED";

/** 규칙 메타데이터. docs/08 §5.2. */
export interface RuleDefinition {
  ruleId: string;
  ruleVersion: string;
  purpose: string;
  inputFields: readonly string[];
  /** 임계값 (현재 전부 가설, docs/01 FR-04 / PM_GUIDE 10.2). */
  thresholds: Readonly<Record<string, number>>;
  effectiveFrom: string;
  approvalStatus: RuleApprovalStatus;
}

/** 규칙 1건의 판정 기록. docs/08 §5.3. */
export interface RuleEvaluation {
  evaluationId: string;
  ruleId: string;
  ruleVersion: string;
  internalMarket: string;
  symbol: string;
  resultStatus: RuleResultStatus;
  reasonCode: string | null;
  detail: string;
  evaluatedAt: string;
}

/** 한 종목(심볼)에 대해 모든 규칙을 평가한 결과 묶음. */
export interface CandidateEvaluationResult {
  internalMarket: string;
  symbol: string;
  evaluations: readonly RuleEvaluation[];
  /** 개별 규칙 중 가장 보수적인 상태로 집계 (aggregate.ts). */
  overallStatus: RuleResultStatus;
}
