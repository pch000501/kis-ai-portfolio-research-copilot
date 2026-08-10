import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/services/kis-gateway", async () => {
  const actual = await vi.importActual<typeof import("@/services/kis-gateway")>("@/services/kis-gateway");
  return {
    ...actual,
    KisGateway: {
      getDomesticCashBalance: vi.fn(),
      getDomesticPositions: vi.fn(),
      getOverseasCashBalance: vi.fn(),
      getOverseasPositions: vi.fn(),
      getFxRates: vi.fn(),
      getDomesticPrice: vi.fn(),
      getDomesticDailyBars: vi.fn(),
      getOverseasPrice: vi.fn(),
      getOverseasDailyBars: vi.fn(),
      submitDomesticOrder: vi.fn(),
      submitOverseasOrder: vi.fn(),
    },
  };
});

// determineKrxMarketStatus는 실제 시스템 시각을 본다 — 테스트가 실행되는 시간대에 따라
// 결과가 달라지면 안 되므로 항상 OPEN으로 고정한다(장운영시간 자체는 market-hours.test.ts가 검증).
vi.mock("@/domain/order-orchestrator", async () => {
  const actual = await vi.importActual<typeof import("@/domain/order-orchestrator")>("@/domain/order-orchestrator");
  return { ...actual, determineKrxMarketStatus: () => "OPEN" as const };
});

import { getAllAuditEvents, resetAuditLogForTests } from "@/services/audit-log/store";
import { KisApiError, KisGateway } from "@/services/kis-gateway";
import { appendProposal, getProposalById, resetProposalsForTests } from "@/services/order-orchestrator/store";
import { submitProposal } from "@/services/order-orchestrator/submit-proposal";
import { appendPortfolioValueObservation, resetPortfolioHistoryForTests } from "@/services/portfolio-history";
import type { OrderProposal } from "@/types/order";

/** RULE-MAX-DRAWDOWN은 관측치가 2개 이상이어야 계산된다(calculate-max-drawdown.ts) — 재검사가
 * INSUFFICIENT_DATA로 막히지 않도록 미리 2개를 채워둔다. */
function seedMaxDrawdownHistory() {
  appendPortfolioValueObservation({ observedAt: "2026-08-09T00:00:00.000Z", totalMarketValueKRW: 10_000_000 });
  appendPortfolioValueObservation({ observedAt: "2026-08-10T00:00:00.000Z", totalMarketValueKRW: 10_000_000 });
}

const T = "2026-08-07T00:00:00.000Z";

function dailyBar(volume: number) {
  return {
    internalMarket: "KR_EQUITY",
    symbol: "005930",
    tradingDate: "20260101",
    open: 230_000,
    high: 231_000,
    low: 229_000,
    close: 230_500,
    volume,
    retrievedAt: T,
    dataStatus: "OK" as const,
    source: "test",
    sourceTrId: "test",
  };
}

function approvedProposal(overrides: Partial<OrderProposal> = {}): OrderProposal {
  return {
    proposalId: "prop-1",
    proposalVersion: 1,
    evaluationId: "eval-1",
    internalMarket: "KR_EQUITY",
    symbol: "005930",
    side: "BUY",
    orderType: "MARKET",
    quantity: 1,
    estimatedAmount: 230_500,
    postOrderWeight: 0.1, // currentWeight(0)과 10%p 차이 → RULE-WEIGHT-DEVIATION이 CANDIDATE가 되도록
    blockingConditions: [],
    status: "APPROVED",
    supersededBy: null,
    createdAt: T,
    ...overrides,
  };
}

describe("submitProposal", () => {
  beforeEach(() => {
    vi.clearAllMocks();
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
      price: 230_500,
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

  it("APPROVED 상태가 아니면 예외를 던진다(decideAfterPreflight의 가드)", async () => {
    appendProposal(approvedProposal({ status: "PROPOSED" }));
    await expect(submitProposal("prop-1", "corr-1")).rejects.toThrow();
  });

  it("재검사·제출이 전부 성공하면 SUBMITTED가 되고 brokerOrderId를 기록한다", async () => {
    seedMaxDrawdownHistory();
    appendProposal(approvedProposal());
    vi.mocked(KisGateway.submitDomesticOrder).mockResolvedValue({
      brokerOrderId: "0000021894",
      submittedPriceKrw: 230_500,
      submittedAt: T,
    });

    const result = await submitProposal("prop-1", "corr-1");

    expect(result.outcome).toBe("SUBMITTED");
    if (result.outcome === "SUBMITTED") {
      expect(result.execution.brokerOrderId).toBe("0000021894");
      expect(result.execution.orderStatus).toBe("SUBMITTED");
    }
    expect(getProposalById("prop-1")?.status).toBe("SUBMITTED");

    const orderEvents = getAllAuditEvents().filter((e) => e.eventType === "ORDER");
    expect(orderEvents.some((e) => e.relatedEntityType === "OrderExecution")).toBe(true);
    const preflightEvents = getAllAuditEvents().filter((e) => e.eventType === "PREFLIGHT");
    expect(preflightEvents).toHaveLength(1);
  });

  it("KIS가 명확히 거부하면(rt_cd 포함 KisApiError) FAILED로 기록한다", async () => {
    seedMaxDrawdownHistory();
    appendProposal(approvedProposal());
    vi.mocked(KisGateway.submitDomesticOrder).mockRejectedValue(
      new KisApiError("모의투자 주문처리가 안되었습니다(호가단위 오류)", "VTTC0802U", "1"),
    );

    const result = await submitProposal("prop-1", "corr-1");

    expect(result.outcome).toBe("FAILED");
    expect(getProposalById("prop-1")?.status).toBe("FAILED");
  });

  it("모호한 실패(네트워크 예외 등, rtCd 없음)는 UNCERTAIN으로 기록하고 재시도하지 않는다", async () => {
    seedMaxDrawdownHistory();
    appendProposal(approvedProposal());
    vi.mocked(KisGateway.submitDomesticOrder).mockRejectedValue(new Error("fetch failed"));

    const result = await submitProposal("prop-1", "corr-1");

    expect(result.outcome).toBe("UNCERTAIN");
    expect(getProposalById("prop-1")?.status).toBe("UNCERTAIN");
    expect(KisGateway.submitDomesticOrder).toHaveBeenCalledTimes(1);
  });

  it("예수금이 부족하면 RECHECK_FAILED로 제출을 막는다", async () => {
    appendProposal(approvedProposal({ estimatedAmount: 999_999_999 }));
    vi.mocked(KisGateway.getDomesticCashBalance).mockResolvedValue({
      accountRefMasked: "****0000",
      accountProductCode: "01",
      currency: "KRW",
      depositAmount: 10_000_000,
      withdrawableAmount: 10_000_000,
      retrievedAt: T,
      dataStatus: "OK",
    });

    const result = await submitProposal("prop-1", "corr-1");

    expect(result.outcome).toBe("RECHECK_FAILED");
    expect(KisGateway.submitDomesticOrder).not.toHaveBeenCalled();
    expect(getProposalById("prop-1")?.status).toBe("PROPOSED");
  });

  it("SELL 주문안도 제출을 지원한다(2026-08-10 매도 TR_ID VTTC0801U 실증 반영)", async () => {
    seedMaxDrawdownHistory();
    vi.mocked(KisGateway.getDomesticPositions).mockResolvedValue([
      {
        accountRefMasked: "****0000",
        accountProductCode: "01",
        internalMarket: "KR_EQUITY",
        symbol: "005930",
        currency: "KRW",
        positionQuantity: 6,
        averagePrice: 230_500,
        nativeMarketValue: 1_383_000,
        retrievedAt: T,
        dataStatus: "OK",
      },
    ]);
    appendProposal(
      approvedProposal({
        side: "SELL",
        quantity: 1,
        estimatedAmount: 230_500,
        postOrderWeight: 0.05, // 보유(현재비중 약 13.8%)에서 5%까지 줄이는 매도 — 10%p 가까운 이탈
      }),
    );
    vi.mocked(KisGateway.submitDomesticOrder).mockResolvedValue({
      brokerOrderId: "0000025892",
      submittedPriceKrw: 231_000,
      submittedAt: T,
    });

    const result = await submitProposal("prop-1", "corr-1");

    expect(result.outcome).toBe("SUBMITTED");
    expect(KisGateway.submitDomesticOrder).toHaveBeenCalledWith("SELL", "005930", 1, 230_500);
  });

  it("해외(나스닥) 매수 주문안도 제출을 지원한다(2026-08-10 VTTT1002U 형식 실증 반영)", async () => {
    seedMaxDrawdownHistory();
    vi.mocked(KisGateway.getOverseasCashBalance).mockResolvedValue({
      accountRefMasked: "****0000",
      accountProductCode: "01",
      currency: "USD",
      depositAmount: 5_000,
      withdrawableAmount: 5_000,
      retrievedAt: T,
      dataStatus: "OK",
    });
    vi.mocked(KisGateway.getFxRates).mockResolvedValue([
      {
        baseCurrency: "USD",
        quoteCurrency: "KRW",
        rate: 1420.1,
        rateType: "frst_bltn_exrt",
        source: "test",
        retrievedAt: T,
        status: "HYPOTHESIS",
        dataStatus: "OK",
      },
    ]);
    vi.mocked(KisGateway.getOverseasPrice).mockResolvedValue({
      internalMarket: "US_NASDAQ",
      symbol: "AAPL",
      currency: "USD",
      price: 313.33,
      changeAmount: 1,
      changeRate: 0.2,
      volume: 1_000_000,
      retrievedAt: T,
      dataStatus: "OK",
      source: "test",
      sourceTrId: "test",
    });
    vi.mocked(KisGateway.getOverseasDailyBars).mockResolvedValue(
      Array.from({ length: 20 }, () => dailyBar(1_000_000)),
    );
    appendProposal(
      approvedProposal({
        internalMarket: "US_NASDAQ",
        symbol: "AAPL",
        quantity: 1,
        estimatedAmount: 445_000,
        postOrderWeight: 0.1,
      }),
    );
    vi.mocked(KisGateway.submitOverseasOrder).mockResolvedValue({
      brokerOrderId: null, // 2026-08-10 PoC는 "영업일이 아님"으로 거부돼 아직 ODNO 미확보
      submittedPriceUsd: 313.33,
      submittedAt: T,
    });

    const result = await submitProposal("prop-1", "corr-1");

    expect(result.outcome).toBe("SUBMITTED");
    expect(KisGateway.submitOverseasOrder).toHaveBeenCalledWith("BUY", "US_NASDAQ", "AAPL", 1, 313.33);
    expect(KisGateway.submitDomesticOrder).not.toHaveBeenCalled();
  });

  it("해외(나스닥) 매도 주문안도 제출을 지원한다(2026-08-10 VTTT1001U 문헌 교차검증 반영)", async () => {
    seedMaxDrawdownHistory();
    vi.mocked(KisGateway.getOverseasCashBalance).mockResolvedValue({
      accountRefMasked: "****0000",
      accountProductCode: "01",
      currency: "USD",
      depositAmount: 5_000,
      withdrawableAmount: 5_000,
      retrievedAt: T,
      dataStatus: "OK",
    });
    vi.mocked(KisGateway.getFxRates).mockResolvedValue([
      {
        baseCurrency: "USD",
        quoteCurrency: "KRW",
        rate: 1420.1,
        rateType: "frst_bltn_exrt",
        source: "test",
        retrievedAt: T,
        status: "HYPOTHESIS",
        dataStatus: "OK",
      },
    ]);
    vi.mocked(KisGateway.getOverseasPositions).mockResolvedValue([
      {
        accountRefMasked: "****0000",
        accountProductCode: "01",
        internalMarket: "US_NASDAQ",
        symbol: "AAPL",
        currency: "USD",
        positionQuantity: 3,
        averagePrice: 300,
        nativeMarketValue: 940,
        retrievedAt: T,
        dataStatus: "OK",
      },
    ]);
    vi.mocked(KisGateway.getOverseasPrice).mockResolvedValue({
      internalMarket: "US_NASDAQ",
      symbol: "AAPL",
      currency: "USD",
      price: 313.33,
      changeAmount: 1,
      changeRate: 0.2,
      volume: 1_000_000,
      retrievedAt: T,
      dataStatus: "OK",
      source: "test",
      sourceTrId: "test",
    });
    vi.mocked(KisGateway.getOverseasDailyBars).mockResolvedValue(
      Array.from({ length: 20 }, () => dailyBar(1_000_000)),
    );
    appendProposal(
      approvedProposal({
        internalMarket: "US_NASDAQ",
        symbol: "AAPL",
        side: "SELL",
        quantity: 2,
        estimatedAmount: 890_000, // RULE-MIN-ORDER-AMOUNT(2%) 통과에 필요한 최소 규모
        postOrderWeight: 0, // 보유(현재비중 약 7.2%)에서 전량 매도 — 5%p 이상 이탈 보장
      }),
    );
    vi.mocked(KisGateway.submitOverseasOrder).mockResolvedValue({
      brokerOrderId: null, // 문헌 교차검증만 됐고 실제 PoC는 미실행(미국 장중 예정)
      submittedPriceUsd: 313.33,
      submittedAt: T,
    });

    const result = await submitProposal("prop-1", "corr-1");

    expect(result.outcome).toBe("SUBMITTED");
    expect(KisGateway.submitOverseasOrder).toHaveBeenCalledWith("SELL", "US_NASDAQ", "AAPL", 2, 313.33);
  });

  it("존재하지 않는 주문안이면 NOT_FOUND를 반환한다", async () => {
    const result = await submitProposal("no-such-id", "corr-1");
    expect(result.outcome).toBe("NOT_FOUND");
  });
});
