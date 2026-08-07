import type { OrderProposal, OrderSide } from "@/types/order";

export interface CreateProposalInput {
  proposalId: string;
  evaluationId: string;
  internalMarket: string;
  symbol: string;
  side: OrderSide;
  orderType: string;
  quantity: number;
  estimatedAmount: number;
  postOrderWeight: number | null;
  blockingConditions: readonly string[];
  createdAt: string;
}

/** 새 주문안(버전 1)을 만든다. 상태는 항상 PROPOSED로 시작한다 — 기본 상태는 항상 미승인(docs/07 §8). */
export function createProposal(input: CreateProposalInput): OrderProposal {
  return {
    proposalId: input.proposalId,
    proposalVersion: 1,
    evaluationId: input.evaluationId,
    internalMarket: input.internalMarket,
    symbol: input.symbol,
    side: input.side,
    orderType: input.orderType,
    quantity: input.quantity,
    estimatedAmount: input.estimatedAmount,
    postOrderWeight: input.postOrderWeight,
    blockingConditions: input.blockingConditions,
    status: "PROPOSED",
    supersededBy: null,
    createdAt: input.createdAt,
  };
}

export interface ReviseProposalInput {
  newProposalId: string;
  evaluationId: string;
  quantity: number;
  estimatedAmount: number;
  postOrderWeight: number | null;
  blockingConditions: readonly string[];
  createdAt: string;
}

export interface ReviseProposalResult {
  supersededProposal: OrderProposal;
  newProposal: OrderProposal;
}

/**
 * 기존 주문안을 새 버전으로 대체한다(docs/08 §6.1 supersededBy, FR-07 AC "승인 후 주문안이
 * 바뀌면 기존 승인은 무효화된다"). 이전 승인은 버전 불일치로 자동 무효가 된다 —
 * isApprovalValid()가 supersededBy != null인 이전 버전에 대해 항상 false를 반환한다.
 */
export function reviseProposal(previous: OrderProposal, input: ReviseProposalInput): ReviseProposalResult {
  const newProposal: OrderProposal = {
    proposalId: input.newProposalId,
    proposalVersion: previous.proposalVersion + 1,
    evaluationId: input.evaluationId,
    internalMarket: previous.internalMarket,
    symbol: previous.symbol,
    side: previous.side,
    orderType: previous.orderType,
    quantity: input.quantity,
    estimatedAmount: input.estimatedAmount,
    postOrderWeight: input.postOrderWeight,
    blockingConditions: input.blockingConditions,
    status: "PROPOSED",
    supersededBy: null,
    createdAt: input.createdAt,
  };

  const supersededProposal: OrderProposal = {
    ...previous,
    supersededBy: newProposal.proposalId,
  };

  return { supersededProposal, newProposal };
}
