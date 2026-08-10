/**
 * Order Orchestrator 공개 API (docs/07 §8, docs/01 FR-07/08/14).
 *
 * Proposed → Approved → Preflight(재검사+멱등성 확인) → Submitted 전체 상태 전이를 담당한다.
 * 실제 KIS 제출 호출 자체(KisGateway.submitDomesticBuyOrder)는 이 모듈 밖(Gateway)에 있고,
 * 그 결과를 Submitted/Uncertain/Failed로 매핑하는 건 services/order-orchestrator/submit-proposal.ts다
 * (P2, 2026-08-10 사용자 승인 하에 장중 실제 접수·체결 확인 완료).
 */
export { decideApproval, isApprovalValid } from "./approve";
export type { DecideApprovalInput, DecideApprovalResult } from "./approve";
export { decideAfterPreflight } from "./decide-after-preflight";
export type { PreflightDecision } from "./decide-after-preflight";
export { buildIdempotencyKey, isDuplicateOrder } from "./idempotency";
export { determineKrxMarketStatus } from "./market-hours";
export { evaluatePreflight } from "./preflight";
export type { PreflightInputs } from "./preflight";
export { createProposal, reviseProposal } from "./propose";
export type { CreateProposalInput, ReviseProposalInput, ReviseProposalResult } from "./propose";
export { sizeOrder } from "./size-order";
export type { SizedOrder, SizeOrderInput } from "./size-order";
