import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/services/kis-gateway", () => ({
  KisGateway: {
    getDomesticCashBalance: vi.fn(),
    getDomesticPositions: vi.fn(),
    getOverseasCashBalance: vi.fn(),
    getOverseasPositions: vi.fn(),
    getFxRates: vi.fn(),
    getDomesticPrice: vi.fn(),
    getDomesticDailyBars: vi.fn(),
  },
}));

import { getAllAuditEvents, resetAuditLogForTests } from "@/services/audit-log/store";
import { KisGateway } from "@/services/kis-gateway";
import { getAllProposals, resetProposalsForTests } from "@/services/order-orchestrator/store";
import { reviewCandidate } from "@/services/order-review/review-candidate";

const T = "2026-08-07T00:00:00.000Z";

function dailyBar(volume: number) {
  return {
    internalMarket: "KR_EQUITY",
    symbol: "005930",
    tradingDate: "20260101",
    open: 70_000,
    high: 71_000,
    low: 69_000,
    close: 70_000,
    volume,
    retrievedAt: T,
    dataStatus: "OK" as const,
    source: "test",
    sourceTrId: "test",
  };
}

describe("reviewCandidate", () => {
  beforeEach(() => {
    resetAuditLogForTests();
    resetProposalsForTests();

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
    vi.mocked(KisGateway.getDomesticPrice).mockResolvedValue({
      internalMarket: "KR_EQUITY",
      symbol: "005930",
      currency: "KRW",
      price: 70_000,
      changeAmount: 100,
      changeRate: 0.2,
      volume: 1_000_000,
      retrievedAt: T,
      dataStatus: "OK",
      source: "test",
      sourceTrId: "test",
    });
    vi.mocked(KisGateway.getDomesticDailyBars).mockResolvedValue(
      Array.from({ length: 20 }, () => dailyBar(1_000_000)),
    );
  });

  it("실제 시스템 상태(MDD 계산 정책 미확정)에서는 5개 규칙 중 MDD가 INSUFFICIENT_DATA라 NOT_CANDIDATE가 정직한 결과다", async () => {
    // PortfolioSnapshot.maxDrawdown은 calculate-snapshot.ts에서 항상 null이다(FR-03 AC) —
    // 이는 이 테스트가 Gateway를 모킹해도 우회할 수 없는, 실제 시스템의 정직한 한계다.
    const result = await reviewCandidate({
      internalMarket: "KR_EQUITY",
      symbol: "005930",
      targetWeight: 0.1,
      correlationId: "corr-1",
    });

    expect(result.outcome).toBe("NOT_CANDIDATE");
    const mddRule = result.evaluation.evaluations.find((e) => e.ruleId === "RULE-MAX-DRAWDOWN");
    expect(mddRule?.resultStatus).toBe("INSUFFICIENT_DATA");

    // 나머지 4개 규칙은 실제로 CANDIDATE여야 한다(목표비중 10%, 보유 없음 → 이탈 10%p).
    const weightRule = result.evaluation.evaluations.find((e) => e.ruleId === "RULE-WEIGHT-DEVIATION");
    expect(weightRule?.resultStatus).toBe("CANDIDATE");

    expect(getAllProposals()).toEqual([]); // NOT_CANDIDATE면 주문안이 생성되지 않는다
  });

  it("5개 규칙 평가가 전부 감사 이벤트로 기록된다", async () => {
    await reviewCandidate({ internalMarket: "KR_EQUITY", symbol: "005930", targetWeight: 0.1, correlationId: "corr-2" });

    const ruleEvalEvents = getAllAuditEvents().filter((event) => event.eventType === "RULE_EVAL");
    expect(ruleEvalEvents).toHaveLength(5);
    expect(ruleEvalEvents.every((event) => event.correlationId === "corr-2")).toBe(true);
  });

  it("보유하지 않은 종목은 현재 비중을 0으로 취급한다(누락이 아니라 확인된 값)", async () => {
    const result = await reviewCandidate({
      internalMarket: "KR_EQUITY",
      symbol: "005930",
      targetWeight: 0.1,
      correlationId: "corr-3",
    });

    const weightRule = result.evaluation.evaluations.find((e) => e.ruleId === "RULE-WEIGHT-DEVIATION");
    expect(weightRule?.detail).toContain("10.00%p");
  });

  it("Gateway 조회가 실패하면 예외를 그대로 전파한다", async () => {
    vi.mocked(KisGateway.getDomesticPrice).mockRejectedValue(new Error("시세 조회 실패"));
    await expect(
      reviewCandidate({ internalMarket: "KR_EQUITY", symbol: "005930", targetWeight: 0.1, correlationId: "corr-4" }),
    ).rejects.toThrow("시세 조회 실패");
  });
});
