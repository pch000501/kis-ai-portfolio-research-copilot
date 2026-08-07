/**
 * Order Orchestrator 타입 (docs/08 §6, docs/07 §8 상태 머신, docs/01 FR-07/08/14).
 *
 * 실제 KIS 주문 API 호출(매수/매도)은 이 구현 범위에 포함하지 않는다 — 정확한 모의
 * `TR_ID`가 아직 미확정이고, docs/09 §체크리스트에 "실제 호출은 별도 승인 필요(P2)"로
 * 명시돼 있다. 이 모듈은 Submitted 직전까지의 상태 전이(제안→승인→재검사→멱등성 확인)만
 * 담당하며, 실제 제출은 별도 승인 이후 Gateway에 주문 메서드를 추가해 연결한다.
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

/** docs/08 §6.4. 실제 제출은 이 구현 범위 밖 — 타입만 정의해 향후 P2 연결 지점을 명시한다. */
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
