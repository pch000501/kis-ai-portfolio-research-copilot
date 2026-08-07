import { describe, expect, it } from "vitest";
import { createProposal, reviseProposal } from "@/domain/order-orchestrator/propose";

const BASE_INPUT = {
  proposalId: "prop-1",
  evaluationId: "RULE-WEIGHT-DEVIATION@0.1-hypothesis:KR_EQUITY:005930:t1",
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

describe("createProposal", () => {
  it("버전 1, 상태 PROPOSED, supersededBy=null로 생성된다", () => {
    const proposal = createProposal(BASE_INPUT);
    expect(proposal.proposalVersion).toBe(1);
    expect(proposal.status).toBe("PROPOSED");
    expect(proposal.supersededBy).toBeNull();
  });
});

describe("reviseProposal", () => {
  it("버전을 올리고 이전 주문안의 supersededBy를 새 proposalId로 채운다", () => {
    const original = createProposal(BASE_INPUT);
    const { supersededProposal, newProposal } = reviseProposal(original, {
      newProposalId: "prop-2",
      evaluationId: BASE_INPUT.evaluationId,
      quantity: 12,
      estimatedAmount: 600_000,
      postOrderWeight: 0.36,
      blockingConditions: [],
      createdAt: "2026-08-07T01:00:00.000Z",
    });

    expect(supersededProposal.supersededBy).toBe("prop-2");
    expect(newProposal.proposalVersion).toBe(2);
    expect(newProposal.status).toBe("PROPOSED");
    expect(newProposal.supersededBy).toBeNull();
  });
});
