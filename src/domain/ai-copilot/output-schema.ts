import { z } from "zod";

/**
 * AI(또는 템플릿 생성기)가 만든 구조화 출력의 런타임 검증 스키마(docs/07 §10 출력 계약:
 * "구조화 출력은 다시 런타임 검증한다"). 실제 LLM을 붙이면 이 스키마가 그 응답의
 * 1차 방어선이 된다 — 여기를 통과하지 못하면 근거 연결 검증(validate-briefing.ts)으로
 * 넘어가지도 않는다.
 */
export const BRIEFING_SECTION_IDS = [
  "MARKET_SUMMARY",
  "PORTFOLIO_INTERPRETATION",
  "CANDIDATE_RATIONALE",
  "RISK_WARNING",
  "DATA_WARNING",
  "REVIEW_QUESTION",
] as const;

export const RawEvidenceLinkSchema = z.object({
  field: z.string().min(1),
  value: z.string(),
});

export const RawBriefingSectionSchema = z.object({
  sectionId: z.enum(BRIEFING_SECTION_IDS),
  isHold: z.boolean(),
  content: z.string().min(1),
  evidence: z.array(RawEvidenceLinkSchema),
});

export const RawBriefingOutputSchema = z.object({
  sections: z.array(RawBriefingSectionSchema).min(1),
});

export type RawBriefingOutput = z.infer<typeof RawBriefingOutputSchema>;
export type RawBriefingSection = z.infer<typeof RawBriefingSectionSchema>;
