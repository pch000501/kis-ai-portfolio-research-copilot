import type { OrderProposal, PreflightSnapshot } from "@/types/order";

export type PreflightDecision =
  | { outcome: "READY_TO_SUBMIT"; proposal: OrderProposal; idempotencyKey: string }
  | { outcome: "RECHECK_FAILED"; proposal: OrderProposal; failureReasons: readonly string[] }
  | { outcome: "DUPLICATE_BLOCKED"; proposal: OrderProposal; idempotencyKey: string };

/**
 * 재검사 결과 + 멱등성 키를 결합해 최종 전이를 결정한다(docs/07 §8: Preflight → Proposed
 * 재검사 실패, Preflight → Submitted 재검사 통과 + 멱등키 확인). 재검사 실패는 새 주문안이
 * 필요하므로 PROPOSED로 되돌리고, 중복 주문은 재검사와 별개 사유이므로 상태를 바꾸지 않고
 * 차단만 한다 — 둘 다 실제 KIS 제출(Submitted)로는 진행하지 않는다.
 *
 * APPROVED 상태가 아닌 주문안은 애초에 재검사 결과를 반영할 수 없다(decideApproval의
 * PROPOSED 전제와 대칭) — 승인 없이(또는 거절/이미 제출된 주문안이) Preflight를 거쳐
 * READY_TO_SUBMIT으로 새어나가는 것을 막는다.
 */
export function decideAfterPreflight(
  proposal: OrderProposal,
  snapshot: PreflightSnapshot,
  idempotencyKey: string,
  existingIdempotencyKeys: ReadonlySet<string>,
): PreflightDecision {
  if (proposal.status !== "APPROVED") {
    throw new Error(`APPROVED 상태가 아닌 주문안(현재: ${proposal.status})은 재검사 결과를 반영할 수 없음`);
  }

  if (!snapshot.allPassed) {
    return {
      outcome: "RECHECK_FAILED",
      proposal: { ...proposal, status: "PROPOSED" },
      failureReasons: snapshot.failureReasons,
    };
  }

  if (existingIdempotencyKeys.has(idempotencyKey)) {
    return { outcome: "DUPLICATE_BLOCKED", proposal, idempotencyKey };
  }

  return {
    outcome: "READY_TO_SUBMIT",
    proposal: { ...proposal, status: "PREFLIGHT" },
    idempotencyKey,
  };
}
