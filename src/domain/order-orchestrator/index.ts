/**
 * Order Orchestrator 공개 API (docs/07 §8, docs/01 FR-07/08/14).
 *
 * Proposed → Approved → Preflight(재검사+멱등성 확인) 까지의 상태 전이를 담당한다.
 * 실제 KIS 주문 제출(Preflight → Submitted 이후)은 이 구현 범위 밖이다 — 모의 주문 TR_ID가
 * 아직 미확정이고 docs/09에 "실제 호출은 별도 승인 필요(P2)"로 명시돼 있어, 별도 승인 후
 * Gateway에 주문 메서드를 추가하고 이 지점에 연결한다.
 */
export { decideApproval, isApprovalValid } from "./approve";
export type { DecideApprovalInput, DecideApprovalResult } from "./approve";
export { decideAfterPreflight } from "./decide-after-preflight";
export type { PreflightDecision } from "./decide-after-preflight";
export { buildIdempotencyKey, isDuplicateOrder } from "./idempotency";
export { evaluatePreflight } from "./preflight";
export type { PreflightInputs } from "./preflight";
export { createProposal, reviseProposal } from "./propose";
export type { CreateProposalInput, ReviseProposalInput, ReviseProposalResult } from "./propose";
export { sizeOrder } from "./size-order";
export type { SizedOrder, SizeOrderInput } from "./size-order";
