/**
 * AI Copilot 출력 타입 (docs/08 §7.1 AIBriefing, docs/01 FR-06, PM_GUIDE 11장).
 *
 * AI 모델 자체는 아직 미확정이다(docs/01 4장 미확정 사항). 이 타입은 실제 LLM을 붙이든
 * 결정론적 템플릿 생성기(src/domain/ai-copilot/generate-template-briefing.ts)를 쓰든
 * 동일하게 지켜야 하는 출력 계약이다 — 어느 쪽이 만들었든 validateBriefingOutput()을
 * 통과해야 유효하다.
 */

export type BriefingSectionId =
  | "MARKET_SUMMARY"
  | "PORTFOLIO_INTERPRETATION"
  | "CANDIDATE_RATIONALE"
  | "RISK_WARNING"
  | "DATA_WARNING"
  | "REVIEW_QUESTION";

export type BriefingValidationStatus = "VALID" | "REJECTED";

/** 근거 필드 1건. field는 BriefingInput 기준 dot-path, value는 그 경로의 실제 값(문자열화). */
export interface EvidenceLink {
  field: string;
  value: string;
}

export interface BriefingSection {
  sectionId: BriefingSectionId;
  /** true면 데이터 부족으로 판단 보류(FR-06 AC) — content는 보류 사유만 담는다. */
  isHold: boolean;
  content: string;
  evidence: readonly EvidenceLink[];
}

export interface AIBriefing {
  briefingId: string;
  correlationId: string;
  modelVersion: string;
  promptVersion: string;
  /** 근거로 사용한 데이터 중 가장 오래된 retrievedAt (PortfolioSnapshot.inputDataAsOf). */
  inputDataAsOf: string;
  sections: readonly BriefingSection[];
  /** REJECTED면 Order Orchestrator로 어떤 신호도 전달하지 않는다(docs/07 §10). */
  validationStatus: BriefingValidationStatus;
  generatedAt: string;
}
