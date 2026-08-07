/**
 * AI Copilot 공개 API (docs/07 §10, docs/01 FR-06, PM_GUIDE 11장).
 *
 * 실제 LLM 연동은 이 구현 범위 밖이다 — AI 모델 자체가 아직 미확정(docs/01 4장)이라,
 * 대신 결정론적 템플릿 생성기(generateTemplateBriefing)를 기본 구현으로 둔다. 실제 모델을
 * 붙이더라도 그 응답은 반드시 createBriefing()을 거쳐 validateBriefingOutput()의 근거
 * 무결성 검증을 통과해야 하며, REJECTED면 canProceedToOrderStage()가 false를 반환해
 * Order Orchestrator로 진행하지 않는다.
 */
export { buildBriefingInput } from "./briefing-input";
export type { BriefingInput } from "./briefing-input";
export { createBriefing } from "./create-briefing";
export type { CreateBriefingParams } from "./create-briefing";
export { canProceedToOrderStage } from "./gate";
export { generateTemplateBriefing, TEMPLATE_GENERATOR_VERSION } from "./generate-template-briefing";
export { validateBriefingOutput } from "./validate-briefing";
export type { ValidateBriefingResult } from "./validate-briefing";
