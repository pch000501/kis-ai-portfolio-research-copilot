import type { BriefingSection, BriefingValidationStatus } from "@/types/ai-briefing";
import type { BriefingInput } from "./briefing-input";
import { getByPath } from "./get-by-path";
import { RawBriefingOutputSchema } from "./output-schema";

export interface ValidateBriefingResult {
  status: BriefingValidationStatus;
  sections: readonly BriefingSection[];
  reasons: readonly string[];
}

/**
 * 구조화 출력 런타임 검증(docs/07 §10, FR-06 AC). 두 단계로 검증한다:
 * 1) shape 검증(zod) — 섹션 구조 자체가 올바른가.
 * 2) 근거 무결성 검증 — 판단 보류가 아닌 섹션마다 근거가 있고, 그 근거의 field가 실제
 *    입력 데이터에 존재하며 주장한 value와 실제 값이 일치하는가. 하나라도 어긋나면
 *    "제공되지 않은 근거"를 댄 것이므로 REJECTED다 — Order Orchestrator로 진행하지 않는다.
 */
export function validateBriefingOutput(raw: unknown, input: BriefingInput): ValidateBriefingResult {
  const parsed = RawBriefingOutputSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      status: "REJECTED",
      sections: [],
      reasons: parsed.error.issues.map((issue) => `${issue.path.join(".") || "(root)"}: ${issue.message}`),
    };
  }

  const reasons: string[] = [];

  parsed.data.sections.forEach((section, index) => {
    if (!section.isHold && section.evidence.length === 0) {
      reasons.push(`section[${index}] (${section.sectionId}): 판단 보류가 아닌데 근거가 없음`);
      return;
    }

    for (const link of section.evidence) {
      const resolved = getByPath(input, link.field);
      if (resolved === undefined) {
        reasons.push(`section[${index}] (${section.sectionId}): 근거 field "${link.field}"를 입력 데이터에서 찾을 수 없음`);
        continue;
      }
      if (String(resolved) !== link.value) {
        reasons.push(
          `section[${index}] (${section.sectionId}): 근거 field "${link.field}"의 실제 값(${String(resolved)})과 주장한 값(${link.value})이 다름`,
        );
      }
    }
  });

  return {
    status: reasons.length === 0 ? "VALID" : "REJECTED",
    sections: parsed.data.sections,
    reasons,
  };
}
