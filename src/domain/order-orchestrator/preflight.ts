import type { RuleResultStatus } from "@/types/rule-engine";
import type { MarketDataPointForPreflight, OrderProposal, PreflightSnapshot } from "@/types/order";

export interface PreflightInputs {
  preflightSnapshotId: string;
  proposal: OrderProposal;
  /** 종목 원통화. KRW면 환율 재검사를 건너뛴다. */
  currency: string;
  price: MarketDataPointForPreflight;
  /** currency가 KRW가 아니면 필수. */
  fxRate: MarketDataPointForPreflight | null;
  /** BUY일 때 사용 — 인출 가능 예수금. **KRW 환산값이어야 한다**(proposal.estimatedAmount가
   * 항상 KRW라 단위가 안 맞으면 비교가 성립하지 않는다 — 호출자가 원통화 예수금을
   * fxRate로 환산해서 넘겨야 함, 2026-08-10 해외주문 연동 중 발견). */
  withdrawableDeposit: MarketDataPointForPreflight;
  /** SELL일 때 사용 — 조회 자체가 불가하면 null(docs/09: 모의 매도가능수량조회 NOT_SUPPORTED, 잔고로 대체 추정). */
  sellableQuantity: number | null;
  pendingOrderCount: number;
  marketStatus: "OPEN" | "CLOSED" | "UNKNOWN";
  /** Rule Engine으로 최신 데이터를 재평가한 결과(evaluateCandidate().overallStatus). */
  ruleReevaluationStatus: RuleResultStatus;
  checkedAt: string;
}

/**
 * FR-08 실행 직전 재검사. 순수 함수 — 재조회는 호출자(Gateway)가 먼저 수행하고, 이 함수는
 * 그 결과만 판정한다. 항목 하나라도 실패·누락되면 allPassed=false다(0으로 대체하지 않음).
 */
export function evaluatePreflight(inputs: PreflightInputs): PreflightSnapshot {
  const failureReasons: string[] = [];

  if (inputs.marketStatus !== "OPEN") {
    failureReasons.push("MARKET_CLOSED");
  }

  if (inputs.price.dataStatus !== "OK" || inputs.price.value === null) {
    failureReasons.push("PRICE_UNAVAILABLE");
  }

  if (inputs.currency !== "KRW") {
    if (inputs.fxRate === null || inputs.fxRate.dataStatus !== "OK" || inputs.fxRate.value === null) {
      failureReasons.push("FX_RATE_UNAVAILABLE");
    }
  }

  if (inputs.proposal.side === "BUY") {
    if (inputs.withdrawableDeposit.dataStatus !== "OK" || inputs.withdrawableDeposit.value === null) {
      failureReasons.push("DEPOSIT_UNAVAILABLE");
    } else if (inputs.withdrawableDeposit.value < inputs.proposal.estimatedAmount) {
      failureReasons.push("INSUFFICIENT_DEPOSIT");
    }
  } else {
    if (inputs.sellableQuantity === null) {
      failureReasons.push("SELLABLE_QUANTITY_UNAVAILABLE");
    } else if (inputs.sellableQuantity < inputs.proposal.quantity) {
      failureReasons.push("INSUFFICIENT_SELLABLE_QUANTITY");
    }
  }

  if (inputs.pendingOrderCount > 0) {
    failureReasons.push("PENDING_ORDER_EXISTS");
  }

  if (inputs.ruleReevaluationStatus !== "CANDIDATE") {
    failureReasons.push(`RULE_REEVALUATION_${inputs.ruleReevaluationStatus}`);
  }

  return {
    preflightSnapshotId: inputs.preflightSnapshotId,
    proposalId: inputs.proposal.proposalId,
    proposalVersion: inputs.proposal.proposalVersion,
    latestPrice: inputs.price.value,
    latestFxRate: inputs.fxRate?.value ?? null,
    latestDeposit: inputs.withdrawableDeposit.value,
    sellableQuantity: inputs.sellableQuantity,
    pendingOrderCount: inputs.pendingOrderCount,
    marketStatus: inputs.marketStatus,
    allPassed: failureReasons.length === 0,
    failureReasons,
    checkedAt: inputs.checkedAt,
  };
}
