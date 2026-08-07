/**
 * Rule Engine 공개 API (docs/07, PM_GUIDE 10장).
 * 포트폴리오 계산 결과와 시장 데이터를 입력받아 후보/경고/보류/차단/데이터부족을
 * 판정한다. AI는 이 결과를 수정할 수 없다 — Order Orchestrator/AI Copilot은
 * evaluateCandidate()의 반환값만 참조한다.
 */
export { aggregateRuleResults } from "./aggregate";
export type { CandidateEvaluationInput } from "./evaluate-candidate";
export { evaluateCandidate } from "./evaluate-candidate";
export { RULE_DEFINITIONS } from "./rule-definitions";
