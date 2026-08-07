import { describe, expect, it } from "vitest";
import { decideApproval, isApprovalValid } from "@/domain/order-orchestrator/approve";
import { createProposal, reviseProposal } from "@/domain/order-orchestrator/propose";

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

describe("decideApproval", () => {
  it("PROPOSED 상태에 승인하면 APPROVED로 전이한다", () => {
    const proposal = createProposal(BASE_INPUT);
    const { proposal: approved, approval } = decideApproval(proposal, {
      approvalId: "appr-1",
      decision: "APPROVED",
      approvedBy: "user-1",
      decidedAt: "2026-08-07T00:01:00.000Z",
    });

    expect(approved.status).toBe("APPROVED");
    expect(approval.proposalVersion).toBe(proposal.proposalVersion);
    expect(isApprovalValid(approved, approval)).toBe(true);
  });

  it("거절하면 REJECTED로 전이한다", () => {
    const proposal = createProposal(BASE_INPUT);
    const { proposal: rejected } = decideApproval(proposal, {
      approvalId: "appr-1",
      decision: "REJECTED",
      approvedBy: "user-1",
      decidedAt: "2026-08-07T00:01:00.000Z",
    });

    expect(rejected.status).toBe("REJECTED");
  });

  it("이미 새 버전으로 대체된 주문안은 승인할 수 없다", () => {
    const original = createProposal(BASE_INPUT);
    const { supersededProposal } = reviseProposal(original, {
      newProposalId: "prop-2",
      evaluationId: "eval-1",
      quantity: 12,
      estimatedAmount: 600_000,
      postOrderWeight: 0.36,
      blockingConditions: [],
      createdAt: "2026-08-07T01:00:00.000Z",
    });

    expect(() =>
      decideApproval(supersededProposal, {
        approvalId: "appr-1",
        decision: "APPROVED",
        approvedBy: "user-1",
        decidedAt: "2026-08-07T01:01:00.000Z",
      }),
    ).toThrow();
  });

  it("PROPOSED가 아닌 상태(예: 이미 APPROVED)는 다시 승인할 수 없다", () => {
    const proposal = createProposal(BASE_INPUT);
    const { proposal: approved } = decideApproval(proposal, {
      approvalId: "appr-1",
      decision: "APPROVED",
      approvedBy: "user-1",
      decidedAt: "2026-08-07T00:01:00.000Z",
    });

    expect(() =>
      decideApproval(approved, {
        approvalId: "appr-2",
        decision: "APPROVED",
        approvedBy: "user-1",
        decidedAt: "2026-08-07T00:02:00.000Z",
      }),
    ).toThrow();
  });
});

describe("isApprovalValid", () => {
  it("주문안이 새 버전으로 대체되면 이전 승인은 더 이상 유효하지 않다(FR-07 AC)", () => {
    const proposal = createProposal(BASE_INPUT);
    const { proposal: approved, approval } = decideApproval(proposal, {
      approvalId: "appr-1",
      decision: "APPROVED",
      approvedBy: "user-1",
      decidedAt: "2026-08-07T00:01:00.000Z",
    });

    const { supersededProposal } = reviseProposal(approved, {
      newProposalId: "prop-2",
      evaluationId: "eval-1",
      quantity: 12,
      estimatedAmount: 600_000,
      postOrderWeight: 0.36,
      blockingConditions: [],
      createdAt: "2026-08-07T01:00:00.000Z",
    });

    expect(isApprovalValid(supersededProposal, approval)).toBe(false);
  });
});
