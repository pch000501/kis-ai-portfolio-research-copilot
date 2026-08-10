/**
 * Order Orchestrator 타입 (docs/08 §6, docs/07 §8 상태 머신, docs/01 FR-07/08/14).
 *
 * 국내주식 매수(`VTTC0802U`)·매도(`VTTC0801U`)는 2026-08-10 P2 PoC로 실제 접수·체결까지
 * 확인됐다(docs/09 3장). 해외주식 주문은 아직 미실증이라 `submitDomesticOrder` 외의 제출
 * 경로는 없다.
 */
import type { DataStatus } from "./kis-domain";

export type OrderSide = "BUY" | "SELL";

export type OrderStatus =
  | "PROPOSED"
  | "APPROVED"
  | "REJECTED"
  | "PREFLIGHT"
  | "SUBMITTED"
  | "UNCERTAIN"
  | "FILLED"
  | "FAILED";

/** docs/08 §6.1. append-only — 변경 시 새 버전을 만들고 이전 버전은 supersededBy로 연결한다. */
export interface OrderProposal {
  proposalId: string;
  proposalVersion: number;
  /** Rule Engine 후보 근거 (evaluateCandidate 결과의 evaluationId 중 하나). */
  evaluationId: string;
  internalMarket: string;
  symbol: string;
  side: OrderSide;
  /** 주문 유형(시장가/지정가 등)은 아직 미확정 — 문자열로 그대로 전달한다. */
  orderType: string;
  quantity: number;
  estimatedAmount: number;
  postOrderWeight: number | null;
  blockingConditions: readonly string[];
  status: OrderStatus;
  /** 새 버전으로 대체된 경우 새 proposalId. null이면 최신 버전. */
  supersededBy: string | null;
  createdAt: string;
}

export type ApprovalDecision = "APPROVED" | "REJECTED";

/** docs/08 §6.2. proposalId/proposalVersion이 현재 최신 버전과 다르면 무효(FR-07 AC). */
export interface Approval {
  approvalId: string;
  proposalId: string;
  proposalVersion: number;
  decision: ApprovalDecision;
  approvedBy: string;
  decidedAt: string;
}

/** docs/08 §6.3. 재검사 없이는 OrderExecution이 생성되지 않는다. */
export interface PreflightSnapshot {
  preflightSnapshotId: string;
  proposalId: string;
  proposalVersion: number;
  latestPrice: number | null;
  latestFxRate: number | null;
  latestDeposit: number | null;
  sellableQuantity: number | null;
  pendingOrderCount: number;
  marketStatus: "OPEN" | "CLOSED" | "UNKNOWN";
  allPassed: boolean;
  failureReasons: readonly string[];
  checkedAt: string;
}

/** 멱등성 키 구성요소 (docs/07 §8, FR-08 AC: 날짜+마스킹계좌+시장+종목+방향+전략버전). */
export interface IdempotencyKeyParts {
  tradingDate: string;
  accountRefMasked: string;
  internalMarket: string;
  symbol: string;
  side: OrderSide;
  strategyVersion: string;
}

/** docs/08 §6.4. `submit-proposal.ts`가 KisGateway 제출 결과를 이 타입으로 매핑한다. */
export interface OrderExecution {
  executionId: string;
  preflightSnapshotId: string;
  idempotencyKey: string;
  environment: "virtual";
  brokerOrderId: string | null;
  orderStatus: "SUBMITTED" | "FILLED" | "FAILED" | "UNCERTAIN";
  submittedAt: string;
  resolvedAt: string | null;
  resultDetail: string | null;
}

export interface MarketDataPointForPreflight {
  value: number | null;
  dataStatus: DataStatus;
}
