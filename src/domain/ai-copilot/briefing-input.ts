import type { CandidateEvaluationResult } from "@/types/rule-engine";
import type { PortfolioSnapshot } from "@/types/portfolio";

/**
 * AI Copilot에 전달되는 유일한 입력. schema 검증을 통과한 정규화 데이터(PortfolioSnapshot,
 * Rule Engine 결과)만 담는다 — 원본 API 응답과 인증정보는 이 타입에 애초에 필드가 없다
 * (docs/07 §10 입력 계약, PM_GUIDE 11.2).
 */
export interface BriefingInput {
  correlationId: string;
  portfolioSnapshot: PortfolioSnapshot;
  candidateEvaluations: readonly CandidateEvaluationResult[];
}

export function buildBriefingInput(
  correlationId: string,
  portfolioSnapshot: PortfolioSnapshot,
  candidateEvaluations: readonly CandidateEvaluationResult[],
): BriefingInput {
  return { correlationId, portfolioSnapshot, candidateEvaluations };
}
