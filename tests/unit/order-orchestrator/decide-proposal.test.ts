import { beforeEach, describe, expect, it } from "vitest";
import { createProposal } from "@/domain/order-orchestrator/propose";
import { getAllAuditEvents, resetAuditLogForTests } from "@/services/audit-log/store";
import { decideProposal } from "@/services/order-orchestrator/decide-proposal";
import { appendProposal, getProposalById, resetProposalsForTests } from "@/services/order-orchestrator/store";

const BASE_INPUT = {
  proposalId: "prop-1",
  evaluationId: "eval-1",
  internalMarket: "KR_EQUITY",
  symbol: "005930",
  side: "BUY" as const,
  orderType: "MARKET",
  quantity: 10,
  estimatedAmount: 500_000,
  postOrderWeight: 0.35,
  blockingConditions: [],
  createdAt: "2026-08-07T00:00:00.000Z",
};

describe("decideProposal", () => {
  beforeEach(() => {
    resetProposalsForTests();
    resetAuditLogForTests();
  });

  it("저장소의 주문안을 승인하고 상태를 갱신하며 감사 이벤트를 남긴다", () => {
    appendProposal(createProposal(BASE_INPUT));

    const result = decideProposal({
      proposalId: "prop-1",
      decision: "APPROVED",
      approvedBy: "user-1",
      correlationId: "corr-1",
    });

    expect(result.outcome).toBe("DECIDED");
    expect(getProposalById("prop-1")?.status).toBe("APPROVED");

    const approvalEvents = getAllAuditEvents().filter((event) => event.eventType === "APPROVAL");
    expect(approvalEvents).toHaveLength(1);
    expect(approvalEvents[0].correlationId).toBe("corr-1");
  });

  it("거절하면 상태가 REJECTED로 바뀐다", () => {
    appendProposal(createProposal(BASE_INPUT));

    decideProposal({ proposalId: "prop-1", decision: "REJECTED", approvedBy: "user-1", correlationId: "corr-1" });

    expect(getProposalById("prop-1")?.status).toBe("REJECTED");
  });

  it("존재하지 않는 주문안이면 NOT_FOUND를 반환한다", () => {
    const result = decideProposal({
      proposalId: "없음",
      decision: "APPROVED",
      approvedBy: "user-1",
      correlationId: "corr-1",
    });
    expect(result.outcome).toBe("NOT_FOUND");
  });

  it("이미 결정된 주문안을 다시 결정하려 하면 예외를 던진다", () => {
    appendProposal(createProposal(BASE_INPUT));
    decideProposal({ proposalId: "prop-1", decision: "APPROVED", approvedBy: "user-1", correlationId: "corr-1" });

    expect(() =>
      decideProposal({ proposalId: "prop-1", decision: "APPROVED", approvedBy: "user-2", correlationId: "corr-2" }),
    ).toThrow();
  });
});
