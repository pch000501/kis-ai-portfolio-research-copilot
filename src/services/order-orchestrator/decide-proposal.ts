import { randomUUID } from "node:crypto";
import { decideApproval } from "@/domain/order-orchestrator/approve";
import { recordApproval } from "@/domain/audit-log/record-helpers";
import { appendAuditEvent } from "@/services/audit-log/store";
import { getProposalById, updateProposal } from "./store";
import type { Approval, ApprovalDecision, OrderProposal } from "@/types/order";

export interface DecideProposalInput {
  proposalId: string;
  decision: ApprovalDecision;
  approvedBy: string;
  correlationId: string;
}

export type DecideProposalResult =
  | { outcome: "DECIDED"; proposal: OrderProposal; approval: Approval }
  | { outcome: "NOT_FOUND" };

/**
 * 저장소에서 주문안을 찾아 승인/거절을 반영하고 감사 이벤트를 남긴다. 이미 결정됐거나
 * 새 버전으로 대체된 주문안이면 decideApproval()이 예외를 던진다(approve.ts 참고) —
 * 호출자(API 라우트)가 그 예외를 잡아 적절한 HTTP 상태로 변환한다.
 */
export function decideProposal(input: DecideProposalInput): DecideProposalResult {
  const proposal = getProposalById(input.proposalId);
  if (!proposal) return { outcome: "NOT_FOUND" };

  const decidedAt = new Date().toISOString();
  const { proposal: updated, approval } = decideApproval(proposal, {
    approvalId: randomUUID(),
    decision: input.decision,
    approvedBy: input.approvedBy,
    decidedAt,
  });

  updateProposal(updated);
  appendAuditEvent(
    recordApproval({ eventId: randomUUID(), correlationId: input.correlationId, occurredAt: decidedAt, approval }),
  );

  return { outcome: "DECIDED", proposal: updated, approval };
}
