import { describe, expect, it } from "vitest";
import { buildBriefingInput } from "@/domain/ai-copilot/briefing-input";
import { validateBriefingOutput } from "@/domain/ai-copilot/validate-briefing";
import { completeSnapshot } from "./fixtures";

describe("validateBriefingOutput", () => {
  const input = buildBriefingInput("corr-1", completeSnapshot(), []);

  it("구조가 잘못되면(zod 실패) REJECTED다", () => {
    const result = validateBriefingOutput({ sections: "not-an-array" }, input);
    expect(result.status).toBe("REJECTED");
    expect(result.reasons.length).toBeGreaterThan(0);
  });

  it("판단 보류가 아닌데 근거가 없으면 REJECTED다", () => {
    const raw = {
      sections: [
        { sectionId: "MARKET_SUMMARY", isHold: false, content: "임의 주장", evidence: [] },
      ],
    };
    const result = validateBriefingOutput(raw, input);
    expect(result.status).toBe("REJECTED");
    expect(result.reasons[0]).toContain("근거가 없음");
  });

  it("근거 field가 입력 데이터에 없으면 REJECTED다(제공되지 않은 근거)", () => {
    const raw = {
      sections: [
        {
          sectionId: "PORTFOLIO_INTERPRETATION",
          isHold: false,
          content: "총 평가금액 10,000,000원",
          evidence: [{ field: "portfolioSnapshot.doesNotExist", value: "10000000" }],
        },
      ],
    };
    const result = validateBriefingOutput(raw, input);
    expect(result.status).toBe("REJECTED");
    expect(result.reasons[0]).toContain("찾을 수 없음");
  });

  it("근거 field는 있지만 주장한 값이 실제 값과 다르면 REJECTED다(숫자 조작 방지)", () => {
    const raw = {
      sections: [
        {
          sectionId: "PORTFOLIO_INTERPRETATION",
          isHold: false,
          content: "총 평가금액 99원",
          evidence: [{ field: "portfolioSnapshot.totalMarketValueKRW", value: "99" }],
        },
      ],
    };
    const result = validateBriefingOutput(raw, input);
    expect(result.status).toBe("REJECTED");
    expect(result.reasons[0]).toContain("다름");
  });

  it("근거가 실제 값과 정확히 일치하면 VALID다", () => {
    const raw = {
      sections: [
        {
          sectionId: "PORTFOLIO_INTERPRETATION",
          isHold: false,
          content: "총 평가금액 10000000원",
          evidence: [{ field: "portfolioSnapshot.totalMarketValueKRW", value: "10000000" }],
        },
      ],
    };
    const result = validateBriefingOutput(raw, input);
    expect(result.status).toBe("VALID");
    expect(result.reasons).toEqual([]);
  });

  it("판단 보류 섹션은 근거가 없어도 통과한다", () => {
    const raw = {
      sections: [{ sectionId: "MARKET_SUMMARY", isHold: true, content: "판단 보류", evidence: [] }],
    };
    const result = validateBriefingOutput(raw, input);
    expect(result.status).toBe("VALID");
  });
});
