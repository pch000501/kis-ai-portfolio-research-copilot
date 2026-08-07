import type { AIBriefing } from "@/types/ai-briefing";

/** 구조화 출력 검증 실패 시 주문 단계로 진행하지 않는다(docs/07 §10, FR-06 AC). */
export function canProceedToOrderStage(briefing: AIBriefing): boolean {
  return briefing.validationStatus === "VALID";
}
