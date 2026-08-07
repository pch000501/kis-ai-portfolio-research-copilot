import type { AIBriefing } from "@/types/ai-briefing";
import type { BriefingInput } from "./briefing-input";
import { validateBriefingOutput } from "./validate-briefing";

export interface CreateBriefingParams {
  briefingId: string;
  modelVersion: string;
  promptVersion: string;
  input: BriefingInput;
  /** generateTemplateBriefing() 결과 또는 (향후) 실제 LLM 응답 JSON. 검증 전이므로 unknown. */
  raw: unknown;
  generatedAt: string;
}

/**
 * raw 출력을 검증하고 AIBriefing으로 감싼다. modelVersion/promptVersion은 감사 대상이므로
 * (FR-09 AC) 호출자가 명시적으로 전달한다 — 어떤 생성기(템플릿/실제 모델)를 썼는지 숨기지
 * 않는다.
 */
export function createBriefing(params: CreateBriefingParams): AIBriefing {
  const { status, sections } = validateBriefingOutput(params.raw, params.input);

  return {
    briefingId: params.briefingId,
    correlationId: params.input.correlationId,
    modelVersion: params.modelVersion,
    promptVersion: params.promptVersion,
    inputDataAsOf: params.input.portfolioSnapshot.inputDataAsOf,
    sections,
    validationStatus: status,
    generatedAt: params.generatedAt,
  };
}
