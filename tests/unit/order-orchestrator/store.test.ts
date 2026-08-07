import { beforeEach, describe, expect, it } from "vitest";
import { createProposal } from "@/domain/order-orchestrator/propose";
import {
  appendProposal,
  getAllProposals,
  getLatestProposals,
  getProposalById,
  resetProposalsForTests,
  updateProposal,
} from "@/services/order-orchestrator/store";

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

describe("order proposal store", () => {
  beforeEach(() => {
    resetProposalsForTests();
  });

  it("append한 주문안을 전체/ID로 조회할 수 있다", () => {
    const proposal = createProposal(BASE_INPUT);
    appendProposal(proposal);

    expect(getAllProposals()).toHaveLength(1);
    expect(getProposalById("prop-1")?.symbol).toBe("005930");
    expect(getProposalById("없음")).toBeUndefined();
  });

  it("supersededBy가 있는 주문안은 getLatestProposals에서 제외된다", () => {
    const original = createProposal(BASE_INPUT);
    const superseded = { ...original, supersededBy: "prop-2" };
    const next = createProposal({ ...BASE_INPUT, proposalId: "prop-2" });
    appendProposal(superseded);
    appendProposal(next);

    const latest = getLatestProposals();
    expect(latest.map((p) => p.proposalId)).toEqual(["prop-2"]);
  });

  it("updateProposal은 기존 항목을 교체한다", () => {
    const proposal = createProposal(BASE_INPUT);
    appendProposal(proposal);
    updateProposal({ ...proposal, status: "APPROVED" });

    expect(getProposalById("prop-1")?.status).toBe("APPROVED");
  });

  it("존재하지 않는 주문안을 updateProposal하면 예외를 던진다", () => {
    expect(() => updateProposal(createProposal(BASE_INPUT))).toThrow();
  });

  it("resetProposalsForTests 이후에는 비어 있다", () => {
    appendProposal(createProposal(BASE_INPUT));
    resetProposalsForTests();
    expect(getAllProposals()).toEqual([]);
  });
});
