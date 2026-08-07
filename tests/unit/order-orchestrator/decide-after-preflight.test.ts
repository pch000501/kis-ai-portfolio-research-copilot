import { describe, expect, it } from "vitest";
import { decideAfterPreflight } from "@/domain/order-orchestrator/decide-after-preflight";
import { createProposal } from "@/domain/order-orchestrator/propose";
import type { PreflightSnapshot } from "@/types/order";

const PROPOSED_PROPOSAL = createProposal({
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

/** Preflight는 APPROVED 상태에서만 반영될 수 있다(decideApproval의 PROPOSED 전제와 대칭). */
const PROPOSAL = { ...PROPOSED_PROPOSAL, status: "APPROVED" as const };

function snapshot(overrides: Partial<PreflightSnapshot> = {}): PreflightSnapshot {
  return {
    preflightSnapshotId: "pf-1",
    proposalId: PROPOSAL.proposalId,
    proposalVersion: PROPOSAL.proposalVersion,
    latestPrice: 100,
    latestFxRate: null,
    latestDeposit: 1_000_000,
    sellableQuantity: null,
    pendingOrderCount: 0,
    marketStatus: "OPEN",
    allPassed: true,
    failureReasons: [],
    checkedAt: "2026-08-07T00:05:00.000Z",
    ...overrides,
  };
}

describe("decideAfterPreflight", () => {
  it("재검사 통과 + 미사용 키면 READY_TO_SUBMIT, 상태는 PREFLIGHT로 전이", () => {
    const decision = decideAfterPreflight(PROPOSAL, snapshot(), "key-1", new Set());
    expect(decision.outcome).toBe("READY_TO_SUBMIT");
    if (decision.outcome === "READY_TO_SUBMIT") {
      expect(decision.proposal.status).toBe("PREFLIGHT");
      expect(decision.idempotencyKey).toBe("key-1");
    }
  });

  it("재검사 실패면 RECHECK_FAILED, 상태는 PROPOSED로 되돌아간다(새 버전 필요)", () => {
    const failed = snapshot({ allPassed: false, failureReasons: ["MARKET_CLOSED"] });
    const decision = decideAfterPreflight(PROPOSAL, failed, "key-1", new Set());
    expect(decision.outcome).toBe("RECHECK_FAILED");
    if (decision.outcome === "RECHECK_FAILED") {
      expect(decision.proposal.status).toBe("PROPOSED");
      expect(decision.failureReasons).toEqual(["MARKET_CLOSED"]);
    }
  });

  it("재검사는 통과했지만 동일 멱등키가 이미 있으면 DUPLICATE_BLOCKED (Submitted로 진행하지 않음)", () => {
    const decision = decideAfterPreflight(PROPOSAL, snapshot(), "key-1", new Set(["key-1"]));
    expect(decision.outcome).toBe("DUPLICATE_BLOCKED");
  });

  it("재검사 실패가 멱등성 중복보다 우선한다", () => {
    const failed = snapshot({ allPassed: false, failureReasons: ["MARKET_CLOSED"] });
    const decision = decideAfterPreflight(PROPOSAL, failed, "key-1", new Set(["key-1"]));
    expect(decision.outcome).toBe("RECHECK_FAILED");
  });

  it("APPROVED가 아닌 주문안(예: 아직 승인 전인 PROPOSED)은 재검사 결과를 반영할 수 없다", () => {
    expect(() => decideAfterPreflight(PROPOSED_PROPOSAL, snapshot(), "key-1", new Set())).toThrow();
  });

  it("REJECTED 주문안도 재검사 결과를 반영할 수 없다", () => {
    const rejected = { ...PROPOSED_PROPOSAL, status: "REJECTED" as const };
    expect(() => decideAfterPreflight(rejected, snapshot(), "key-1", new Set())).toThrow();
  });
});
