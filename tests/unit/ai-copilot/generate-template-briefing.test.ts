import { describe, expect, it } from "vitest";
import { buildBriefingInput } from "@/domain/ai-copilot/briefing-input";
import { generateTemplateBriefing } from "@/domain/ai-copilot/generate-template-briefing";
import { validateBriefingOutput } from "@/domain/ai-copilot/validate-briefing";
import { candidateEvaluation, completeSnapshot, insufficientSnapshot } from "./fixtures";

describe("generateTemplateBriefing", () => {
  it("데이터가 충분하면 스스로 만든 출력이 검증을 통과한다(자기 일관성)", () => {
    const input = buildBriefingInput("corr-1", completeSnapshot(), [
      candidateEvaluation("005930", "CANDIDATE"),
      candidateEvaluation("AAPL", "BLOCKED", "US_NASDAQ"),
    ]);
    const raw = generateTemplateBriefing(input);
    const result = validateBriefingOutput(raw, input);

    expect(result.status).toBe("VALID");
    expect(result.reasons).toEqual([]);
  });

  it("MARKET_SUMMARY는 항상 판단 보류다 (시장 데이터가 입력에 없음)", () => {
    const input = buildBriefingInput("corr-1", completeSnapshot(), []);
    const raw = generateTemplateBriefing(input);
    const marketSection = raw.sections.find((s) => s.sectionId === "MARKET_SUMMARY");

    expect(marketSection?.isHold).toBe(true);
    expect(marketSection?.evidence).toEqual([]);
  });

  it("포트폴리오 데이터가 INSUFFICIENT면 PORTFOLIO_INTERPRETATION은 판단 보류다", () => {
    const input = buildBriefingInput("corr-1", insufficientSnapshot(), []);
    const raw = generateTemplateBriefing(input);
    const section = raw.sections.find((s) => s.sectionId === "PORTFOLIO_INTERPRETATION");

    expect(section?.isHold).toBe(true);
    expect(section?.evidence).toEqual([]);
  });

  it("후보가 없으면 후보 관련 섹션은 '없음'을 정확히 반영한다", () => {
    const input = buildBriefingInput("corr-1", completeSnapshot(), []);
    const raw = generateTemplateBriefing(input);
    const rationale = raw.sections.find((s) => s.sectionId === "CANDIDATE_RATIONALE");
    const review = raw.sections.find((s) => s.sectionId === "REVIEW_QUESTION");

    expect(rationale?.content).toContain("후보가 없음");
    expect(review?.content).toContain("후보 없음");
  });

  it("BLOCKED/WARNING 후보가 있으면 RISK_WARNING에 반영된다", () => {
    const input = buildBriefingInput("corr-1", completeSnapshot(), [
      candidateEvaluation("005930", "WARNING"),
    ]);
    const raw = generateTemplateBriefing(input);
    const risk = raw.sections.find((s) => s.sectionId === "RISK_WARNING");

    expect(risk?.content).toContain("005930");
    expect(risk?.content).toContain("WARNING");
  });

  it("CANDIDATE 상태 후보만 REVIEW_QUESTION에 포함된다", () => {
    const input = buildBriefingInput("corr-1", completeSnapshot(), [
      candidateEvaluation("005930", "CANDIDATE"),
      candidateEvaluation("AAPL", "HOLD", "US_NASDAQ"),
    ]);
    const raw = generateTemplateBriefing(input);
    const review = raw.sections.find((s) => s.sectionId === "REVIEW_QUESTION");

    expect(review?.content).toContain("005930");
    expect(review?.content).not.toContain("AAPL");
  });
});
