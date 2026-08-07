/**
 * 임시 인메모리 주문안 저장소. audit-log의 store.ts와 동일한 이유·관례로 인메모리다 —
 * 영속 저장소는 별도 결정 사항이다(docs/01 NFR-02). 프로세스 재시작 시 전부 사라진다.
 */
import type { OrderProposal } from "@/types/order";

let proposals: OrderProposal[] = [];

export function appendProposal(proposal: OrderProposal): void {
  proposals.push(proposal);
}

export function getAllProposals(): readonly OrderProposal[] {
  return proposals;
}

export function getProposalById(proposalId: string): OrderProposal | undefined {
  return proposals.find((proposal) => proposal.proposalId === proposalId);
}

/** 새 버전으로 대체되지 않은(supersededBy === null) 주문안만 현재 유효하다. */
export function getLatestProposals(): readonly OrderProposal[] {
  return proposals.filter((proposal) => proposal.supersededBy === null);
}

/** 승인/거절/재검사 등으로 상태가 바뀐 주문안을 갱신한다. */
export function updateProposal(updated: OrderProposal): void {
  const index = proposals.findIndex((proposal) => proposal.proposalId === updated.proposalId);
  if (index === -1) {
    throw new Error(`존재하지 않는 주문안을 갱신하려 함: ${updated.proposalId}`);
  }
  proposals[index] = updated;
}

/** 테스트 전용 — 모듈 전역 상태를 초기화한다. */
export function resetProposalsForTests(): void {
  proposals = [];
}
