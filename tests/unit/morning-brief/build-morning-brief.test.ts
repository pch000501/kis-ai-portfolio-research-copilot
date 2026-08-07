import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/services/kis-gateway", () => ({
  KisGateway: {
    getDomesticCashBalance: vi.fn(),
    getDomesticPositions: vi.fn(),
    getOverseasCashBalance: vi.fn(),
    getOverseasPositions: vi.fn(),
    getFxRates: vi.fn(),
  },
}));

import { getAllAuditEvents, resetAuditLogForTests } from "@/services/audit-log/store";
import { KisGateway } from "@/services/kis-gateway";
import { buildMorningBrief } from "@/services/morning-brief/build-morning-brief";
import { resetPortfolioHistoryForTests } from "@/services/portfolio-history";

const T = "2026-08-07T00:00:00.000Z";

describe("buildMorningBrief", () => {
  beforeEach(() => {
    resetAuditLogForTests();
    resetPortfolioHistoryForTests();
    vi.mocked(KisGateway.getDomesticCashBalance).mockResolvedValue({
      accountRefMasked: "****0000",
      accountProductCode: "01",
      currency: "KRW",
      depositAmount: 10_000_000,
      withdrawableAmount: 10_000_000,
      retrievedAt: T,
      dataStatus: "OK",
    });
    vi.mocked(KisGateway.getDomesticPositions).mockResolvedValue([]);
    vi.mocked(KisGateway.getOverseasCashBalance).mockResolvedValue({
      accountRefMasked: "****0000",
      accountProductCode: "01",
      currency: "USD",
      depositAmount: null,
      withdrawableAmount: null,
      retrievedAt: T,
      dataStatus: "MISSING",
    });
    vi.mocked(KisGateway.getOverseasPositions).mockResolvedValue([]);
    vi.mocked(KisGateway.getFxRates).mockResolvedValue([]);
  });

  it("Gateway 응답을 스냅샷·후보·브리핑으로 조립하고 감사 이벤트를 남긴다", async () => {
    const result = await buildMorningBrief("corr-test");

    expect(result.snapshot.cashWeight).toBe(1);
    expect(result.snapshot.dataCompleteness).toBe("PARTIAL"); // 해외 예수금 MISSING
    expect(result.candidateEvaluations).toEqual([]);
    expect(result.briefing.validationStatus).toBe("VALID");
    expect(result.briefing.correlationId).toBe("corr-test");

    const events = getAllAuditEvents();
    expect(events.some((e) => e.eventType === "QUERY")).toBe(true);
    expect(events.some((e) => e.eventType === "CALCULATION")).toBe(true);
    expect(events.some((e) => e.eventType === "AI_BRIEFING")).toBe(true);
    expect(events.every((e) => e.correlationId === "corr-test")).toBe(true);
  });

  it("보유 종목이 있으면 종목별로 Rule Engine 5개 규칙이 평가되고 감사 이벤트가 남는다", async () => {
    vi.mocked(KisGateway.getDomesticPositions).mockResolvedValue([
      {
        accountRefMasked: "****0000",
        accountProductCode: "01",
        internalMarket: "KR_EQUITY",
        symbol: "005930",
        currency: "KRW",
        positionQuantity: 10,
        averagePrice: 70_000,
        nativeMarketValue: 700_000,
        retrievedAt: T,
        dataStatus: "OK",
      },
    ]);

    const result = await buildMorningBrief("corr-test-2");

    expect(result.candidateEvaluations).toHaveLength(1);
    expect(result.candidateEvaluations[0].symbol).toBe("005930");

    // 목표 비중이 미확정이라(docs/01 4장) 비중이탈 규칙은 INSUFFICIENT_DATA가 정상이다.
    const weightRule = result.candidateEvaluations[0].evaluations.find((e) => e.ruleId === "RULE-WEIGHT-DEVIATION");
    expect(weightRule?.resultStatus).toBe("INSUFFICIENT_DATA");

    const ruleEvalEvents = getAllAuditEvents().filter((e) => e.eventType === "RULE_EVAL");
    expect(ruleEvalEvents).toHaveLength(5);
  });

  it("Gateway 호출이 실패하면 예외를 그대로 전파한다(호출자가 실패를 삼키지 않는다)", async () => {
    vi.mocked(KisGateway.getDomesticCashBalance).mockRejectedValue(new Error("KIS 호출 실패"));
    await expect(buildMorningBrief("corr-fail")).rejects.toThrow("KIS 호출 실패");
  });
});
