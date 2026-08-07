import { describe, expect, it } from "vitest";
import { evaluatePreflight } from "@/domain/order-orchestrator/preflight";
import { createProposal } from "@/domain/order-orchestrator/propose";
import type { MarketDataPointForPreflight } from "@/types/order";

const BASE_PROPOSAL = createProposal({
  proposalId: "prop-1",
  evaluationId: "eval-1",
  internalMarket: "KR_EQUITY",
  symbol: "005930",
  side: "BUY",
  orderType: "MARKET",
  quantity: 10,
  estimatedAmount: 500_000,
  postOrderWeight: 0.35,
  blockingConditions: [],
  createdAt: "2026-08-07T00:00:00.000Z",
});

const OK: MarketDataPointForPreflight = { value: 100, dataStatus: "OK" };

function baseInputs(overrides: Partial<Parameters<typeof evaluatePreflight>[0]> = {}) {
  return {
    preflightSnapshotId: "pf-1",
    proposal: BASE_PROPOSAL,
    currency: "KRW",
    price: OK,
    fxRate: null,
    withdrawableDeposit: { value: 1_000_000, dataStatus: "OK" as const },
    sellableQuantity: null,
    pendingOrderCount: 0,
    marketStatus: "OPEN" as const,
    ruleReevaluationStatus: "CANDIDATE" as const,
    checkedAt: "2026-08-07T00:05:00.000Z",
    ...overrides,
  };
}

describe("evaluatePreflight", () => {
  it("모든 항목이 정상이면 allPassed=true", () => {
    const snapshot = evaluatePreflight(baseInputs());
    expect(snapshot.allPassed).toBe(true);
    expect(snapshot.failureReasons).toEqual([]);
  });

  it("휴장이면 MARKET_CLOSED", () => {
    const snapshot = evaluatePreflight(baseInputs({ marketStatus: "CLOSED" }));
    expect(snapshot.allPassed).toBe(false);
    expect(snapshot.failureReasons).toContain("MARKET_CLOSED");
  });

  it("시세가 MISSING이면 PRICE_UNAVAILABLE (0으로 대체하지 않음)", () => {
    const snapshot = evaluatePreflight(baseInputs({ price: { value: null, dataStatus: "MISSING" } }));
    expect(snapshot.failureReasons).toContain("PRICE_UNAVAILABLE");
  });

  it("해외 종목인데 환율이 없으면 FX_RATE_UNAVAILABLE", () => {
    const snapshot = evaluatePreflight(baseInputs({ currency: "USD", fxRate: null }));
    expect(snapshot.failureReasons).toContain("FX_RATE_UNAVAILABLE");
  });

  it("BUY인데 예수금이 부족하면 INSUFFICIENT_DEPOSIT", () => {
    const snapshot = evaluatePreflight(
      baseInputs({ withdrawableDeposit: { value: 100_000, dataStatus: "OK" } }),
    );
    expect(snapshot.failureReasons).toContain("INSUFFICIENT_DEPOSIT");
  });

  it("SELL인데 매도가능수량을 알 수 없으면 SELLABLE_QUANTITY_UNAVAILABLE", () => {
    const sellProposal = { ...BASE_PROPOSAL, side: "SELL" as const };
    const snapshot = evaluatePreflight(baseInputs({ proposal: sellProposal, sellableQuantity: null }));
    expect(snapshot.failureReasons).toContain("SELLABLE_QUANTITY_UNAVAILABLE");
  });

  it("SELL인데 매도가능수량이 주문수량보다 적으면 INSUFFICIENT_SELLABLE_QUANTITY", () => {
    const sellProposal = { ...BASE_PROPOSAL, side: "SELL" as const, quantity: 10 };
    const snapshot = evaluatePreflight(baseInputs({ proposal: sellProposal, sellableQuantity: 5 }));
    expect(snapshot.failureReasons).toContain("INSUFFICIENT_SELLABLE_QUANTITY");
  });

  it("미체결 주문이 있으면 PENDING_ORDER_EXISTS", () => {
    const snapshot = evaluatePreflight(baseInputs({ pendingOrderCount: 1 }));
    expect(snapshot.failureReasons).toContain("PENDING_ORDER_EXISTS");
  });

  it("Rule Engine 재평가가 CANDIDATE가 아니면 사유를 포함해 실패한다", () => {
    const snapshot = evaluatePreflight(baseInputs({ ruleReevaluationStatus: "BLOCKED" }));
    expect(snapshot.failureReasons).toContain("RULE_REEVALUATION_BLOCKED");
  });

  it("여러 항목이 동시에 실패하면 모두 기록한다", () => {
    const snapshot = evaluatePreflight(
      baseInputs({ marketStatus: "CLOSED", pendingOrderCount: 1 }),
    );
    expect(snapshot.failureReasons).toEqual(
      expect.arrayContaining(["MARKET_CLOSED", "PENDING_ORDER_EXISTS"]),
    );
    expect(snapshot.allPassed).toBe(false);
  });
});
