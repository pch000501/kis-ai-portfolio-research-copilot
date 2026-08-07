import type { Approval, ApprovalDecision, OrderProposal } from "@/types/order";

export interface DecideApprovalInput {
  approvalId: string;
  decision: ApprovalDecision;
  approvedBy: string;
  decidedAt: string;
}

export interface DecideApprovalResult {
  proposal: OrderProposal;
  approval: Approval;
}

/**
 * PROPOSED 상태의 주문안에 대해서만 승인/거절을 결정할 수 있다(docs/07 §8: 기본 상태는 항상
 * 미승인이며 명시적 동작 없이는 전이하지 않는다). 이미 새 버전으로 대체됐거나(supersededBy)
 * PROPOSED가 아닌 주문안에 대한 승인 시도는 오류다 — 무효 승인을 조용히 무시하지 않는다.
 */
export function decideApproval(proposal: OrderProposal, input: DecideApprovalInput): DecideApprovalResult {
  if (proposal.supersededBy !== null) {
    throw new Error(
      `이미 새 버전(${proposal.supersededBy})으로 대체된 주문안(${proposal.proposalId} v${proposal.proposalVersion})은 승인할 수 없음`,
    );
  }
  if (proposal.status !== "PROPOSED") {
    throw new Error(`PROPOSED 상태가 아닌 주문안(현재: ${proposal.status})은 승인/거절할 수 없음`);
  }

  const approval: Approval = {
    approvalId: input.approvalId,
    proposalId: proposal.proposalId,
    proposalVersion: proposal.proposalVersion,
    decision: input.decision,
    approvedBy: input.approvedBy,
    decidedAt: input.decidedAt,
  };

  return {
    proposal: { ...proposal, status: input.decision === "APPROVED" ? "APPROVED" : "REJECTED" },
    approval,
  };
}

/** 승인이 현재 주문안 버전에 대해 여전히 유효한지 확인한다(FR-07 AC: 버전 변경 시 기존 승인 무효화). */
export function isApprovalValid(proposal: OrderProposal, approval: Approval): boolean {
  return (
    approval.proposalId === proposal.proposalId &&
    approval.proposalVersion === proposal.proposalVersion &&
    approval.decision === "APPROVED" &&
    proposal.supersededBy === null
  );
}
