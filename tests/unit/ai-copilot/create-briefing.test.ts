import { describe, expect, it } from "vitest";
import { buildBriefingInput } from "@/domain/ai-copilot/briefing-input";
import { createBriefing } from "@/domain/ai-copilot/create-briefing";
import { canProceedToOrderStage } from "@/domain/ai-copilot/gate";
import { generateTemplateBriefing, TEMPLATE_GENERATOR_VERSION } from "@/domain/ai-copilot/generate-template-briefing";
import { candidateEvaluation, completeSnapshot } from "./fixtures";

describe("createBriefing + canProceedToOrderStage", () => {
  it("템플릿 생성기 출력은 VALID이고 주문 단계로 진행할 수 있다", () => {
    const input = buildBriefingInput("corr-1", completeSnapshot(), [candidateEvaluation("005930", "CANDIDATE")]);
    const raw = generateTemplateBriefing(input);

    const briefing = createBriefing({
      briefingId: "briefing-1",
      modelVersion: TEMPLATE_GENERATOR_VERSION,
      promptVersion: TEMPLATE_GENERATOR_VERSION,
      input,
      raw,
      generatedAt: "2026-08-07T00:10:00.000Z",
    });

    expect(briefing.validationStatus).toBe("VALID");
    expect(briefing.correlationId).toBe("corr-1");
    expect(briefing.inputDataAsOf).toBe(input.portfolioSnapshot.inputDataAsOf);
    expect(canProceedToOrderStage(briefing)).toBe(true);
  });

  it("조작된(근거 없는) 출력은 REJECTED이고 주문 단계로 진행할 수 없다", () => {
    const input = buildBriefingInput("corr-1", completeSnapshot(), []);
    const tamperedRaw = {
      sections: [{ sectionId: "MARKET_SUMMARY", isHold: false, content: "시장이 좋습니다", evidence: [] }],
    };

    const briefing = createBriefing({
      briefingId: "briefing-2",
      modelVersion: "hypothetical-llm@1",
      promptVersion: "v1",
      input,
      raw: tamperedRaw,
      generatedAt: "2026-08-07T00:10:00.000Z",
    });

    expect(briefing.validationStatus).toBe("REJECTED");
    expect(canProceedToOrderStage(briefing)).toBe(false);
  });
});
