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
import { resetPortfolioHistoryForTests } from "@/services/portfolio-history";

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

  it("첫 호출은 MDD 관측치가 1개뿐이라 INSUFFICIENT_DATA이고 NOT_CANDIDATE가 정직한 결과다", async () => {
    // fetchPortfolioState가 이번 호출로 관측치를 1개 추가하지만, calculateMaxDrawdown은
    // 2개 미만이면 null을 반환한다(calculate-max-drawdown.ts) — 재시작/첫 호출 직후의
    // 정직한 한계이지 버그가 아니다.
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

  it("두 번째 관측치부터 MDD를 계산할 수 있어(평가금액 변동 없으면 0%) 전체 파이프라인이 PROPOSAL_CREATED까지 도달한다", async () => {
    await reviewCandidate({ internalMarket: "KR_EQUITY", symbol: "005930", targetWeight: 0.1, correlationId: "corr-1a" });
    const result = await reviewCandidate({
      internalMarket: "KR_EQUITY",
      symbol: "005930",
      targetWeight: 0.1,
      correlationId: "corr-1b",
    });

    const mddRule = result.evaluation.evaluations.find((e) => e.ruleId === "RULE-MAX-DRAWDOWN");
    expect(mddRule?.resultStatus).toBe("CANDIDATE"); // 평가금액이 두 관측 모두 동일 → 낙폭 0%
    expect(result.outcome).toBe("PROPOSAL_CREATED");
    if (result.outcome === "PROPOSAL_CREATED") {
      expect(result.proposal.side).toBe("BUY");
      expect(result.proposal.quantity).toBeGreaterThan(0);
    }
    expect(getAllProposals()).toHaveLength(1);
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
