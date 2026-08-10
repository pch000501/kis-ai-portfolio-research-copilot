import { randomUUID } from "node:crypto";
import {
  buildIdempotencyKey,
  decideAfterPreflight,
  determineKrxMarketStatus,
  evaluatePreflight,
} from "@/domain/order-orchestrator";
import { evaluateCandidate } from "@/domain/rule-engine/evaluate-candidate";
import { recordOrder, recordPreflight } from "@/domain/audit-log/record-helpers";
import { appendAuditEvent } from "@/services/audit-log/store";
import { KisApiError, KisGateway } from "@/services/kis-gateway";
import { fetchPortfolioState } from "@/services/portfolio-state";
import { getAllProposals, getProposalById, updateProposal } from "./store";
import type { PreflightSnapshot, OrderExecution, OrderProposal } from "@/types/order";

/** sizeOrder(가설 사이징 정책)와 동일한 HYPOTHESIS 취급 — 정책이 바뀌면 값을 올린다. */
const STRATEGY_VERSION = "sizing-hypothesis@0.1";

export type SubmitProposalResult =
  | { outcome: "SUBMITTED"; proposal: OrderProposal; execution: OrderExecution }
  | { outcome: "FAILED"; proposal: OrderProposal; execution: OrderExecution }
  | { outcome: "UNCERTAIN"; proposal: OrderProposal; execution: OrderExecution }
  | { outcome: "RECHECK_FAILED"; proposal: OrderProposal; snapshot: PreflightSnapshot }
  | { outcome: "DUPLICATE_BLOCKED"; proposal: OrderProposal }
  | { outcome: "NOT_FOUND" };

function formatTradingDateKst(now: Date): string {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(now);
  return parts.replaceAll("-", ""); // en-CA → YYYY-MM-DD
}

/**
 * FR-08 실행 직전 재검사 → 제출. 현재 국내주식(매수·매도)만 지원한다(2026-08-10 P2 PoC 범위,
 * KisGateway.submitDomesticOrder 참고) — 해외주식은 미구현. 알려진 gap: 미체결 조회 API가
 * 모의에서 미확정이라 pendingOrderCount는 항상 0으로 취급한다(docs/09 §8). 매도의 경우
 * sellableQuantity는 확정된 매도가능수량조회 API가 없어 보유수량(heldQuantity)으로 대체
 * 추정한다(docs/09 3장 — 모의 매도가능수량조회 NOT_SUPPORTED).
 */
export async function submitProposal(proposalId: string, correlationId: string): Promise<SubmitProposalResult> {
  const proposal = getProposalById(proposalId);
  if (!proposal) return { outcome: "NOT_FOUND" };

  if (proposal.internalMarket !== "KR_EQUITY") {
    throw new Error("submitProposal은 현재 국내주식만 지원한다(2026-08-10 P2 PoC 범위)");
  }

  const [{ snapshot: portfolioSnapshot, domesticPositions }, quote, dailyBars, cashBalance] = await Promise.all([
    fetchPortfolioState(),
    KisGateway.getDomesticPrice(proposal.symbol),
    KisGateway.getDomesticDailyBars(proposal.symbol),
    KisGateway.getDomesticCashBalance(),
  ]);

  const existingPosition = domesticPositions.find((p) => p.symbol === proposal.symbol);
  const heldQuantity = existingPosition?.positionQuantity ?? 0;
  const totalMarketValueKRW = portfolioSnapshot.totalMarketValueKRW;
  const currentWeight =
    totalMarketValueKRW > 0 && existingPosition?.nativeMarketValue != null
      ? existingPosition.nativeMarketValue / totalMarketValueKRW
      : 0;

  const evaluatedAt = new Date().toISOString();
  // OrderProposal은 원래 목표비중을 별도로 저장하지 않는다. proposal.postOrderWeight가
  // "이 주문안이 도달하려던 비중"이므로 재검사의 targetWeight 대용으로 쓴다 — 만약 그 사이
  // 가격 변동으로 현재 비중이 이미 그 근처까지 왔다면(예: 다른 체결·시세 변화) 재검사가
  // 정확히 그걸 감지해 HOLD로 막아야 하므로, 이 근사는 재검사의 목적과 방향이 일치한다.
  const reevaluation = evaluateCandidate({
    internalMarket: proposal.internalMarket,
    symbol: proposal.symbol,
    currentWeight,
    targetWeight: proposal.postOrderWeight,
    estimatedOrderAmountKRW: proposal.estimatedAmount,
    estimatedOrderQuantity: proposal.quantity,
    totalMarketValueKRW,
    changeRate: quote.changeRate,
    dailyBars,
    maxDrawdownPct: portfolioSnapshot.maxDrawdown,
    evaluatedAt,
  });

  const marketStatus = determineKrxMarketStatus(new Date());
  const preflightSnapshotId = randomUUID();
  const snapshot = evaluatePreflight({
    preflightSnapshotId,
    proposal,
    currency: "KRW",
    price: { value: quote.price, dataStatus: quote.dataStatus },
    fxRate: null,
    withdrawableDeposit: { value: cashBalance.withdrawableAmount, dataStatus: cashBalance.dataStatus },
    sellableQuantity: heldQuantity,
    pendingOrderCount: 0, // 알려진 gap — 미체결 조회 미확정(docs/09 §8)
    marketStatus,
    ruleReevaluationStatus: reevaluation.overallStatus,
    checkedAt: evaluatedAt,
  });

  appendAuditEvent(
    recordPreflight({ eventId: randomUUID(), correlationId, occurredAt: evaluatedAt, snapshot }),
  );

  const tradingDate = formatTradingDateKst(new Date());
  const idempotencyKey = buildIdempotencyKey({
    tradingDate,
    accountRefMasked: cashBalance.accountRefMasked,
    internalMarket: proposal.internalMarket,
    symbol: proposal.symbol,
    side: proposal.side,
    strategyVersion: STRATEGY_VERSION,
  });
  const existingIdempotencyKeys = new Set(
    getAllProposals()
      .filter((p) => p.status === "SUBMITTED" || p.status === "FILLED")
      .map((p) =>
        buildIdempotencyKey({
          tradingDate,
          accountRefMasked: cashBalance.accountRefMasked,
          internalMarket: p.internalMarket,
          symbol: p.symbol,
          side: p.side,
          strategyVersion: STRATEGY_VERSION,
        }),
      ),
  );

  const decision = decideAfterPreflight(proposal, snapshot, idempotencyKey, existingIdempotencyKeys);
  updateProposal(decision.proposal);

  if (decision.outcome === "RECHECK_FAILED") {
    return { outcome: "RECHECK_FAILED", proposal: decision.proposal, snapshot };
  }
  if (decision.outcome === "DUPLICATE_BLOCKED") {
    return { outcome: "DUPLICATE_BLOCKED", proposal: decision.proposal };
  }

  // READY_TO_SUBMIT — 실제 KIS 제출
  const executionId = randomUUID();
  const submittedAt = new Date().toISOString();
  if (quote.price === null) {
    throw new Error("가격 재조회 결과가 null인데 재검사를 통과함 — evaluatePreflight 로직 점검 필요");
  }

  try {
    const result = await KisGateway.submitDomesticOrder(proposal.side, proposal.symbol, proposal.quantity, quote.price);
    const execution: OrderExecution = {
      executionId,
      preflightSnapshotId,
      idempotencyKey,
      environment: "virtual",
      brokerOrderId: result.brokerOrderId,
      orderStatus: "SUBMITTED",
      submittedAt: result.submittedAt,
      resolvedAt: null,
      resultDetail: `지정가 ${result.submittedPriceKrw}원으로 제출`,
    };
    const submittedProposal: OrderProposal = { ...decision.proposal, status: "SUBMITTED" };
    updateProposal(submittedProposal);
    appendAuditEvent(
      recordOrder({
        eventId: randomUUID(),
        correlationId,
        occurredAt: submittedAt,
        relatedEntityType: "OrderExecution",
        relatedEntityId: executionId,
        // brokerOrderId(KIS 주문번호)는 숫자만 10자리일 수 있어 계좌번호 오탐 휴리스틱에
        // 걸릴 수 있다(sensitive-data-guard.ts) — summary 자유문에 넣지 않고 구조화
        // 필드(relatedVersions)에 담는다.
        relatedVersions: result.brokerOrderId ? { brokerOrderId: result.brokerOrderId } : undefined,
        summary: `주문 제출: ${proposal.side} ${proposal.symbol} ${proposal.quantity}주`,
      }),
    );
    return { outcome: "SUBMITTED", proposal: submittedProposal, execution };
  } catch (error) {
    // rtCd가 있으면 KIS가 명확히 거부한 것(FAILED). 없으면 HTTP/해시키/네트워크 수준의
    // 모호한 실패라 UNCERTAIN — 자동 재주문하지 않는다(FR-08 AC).
    const isDefiniteRejection = error instanceof KisApiError && error.rtCd !== undefined;
    const orderStatus: OrderExecution["orderStatus"] = isDefiniteRejection ? "FAILED" : "UNCERTAIN";
    const resultDetail = error instanceof Error ? error.message : String(error);
    const execution: OrderExecution = {
      executionId,
      preflightSnapshotId,
      idempotencyKey,
      environment: "virtual",
      brokerOrderId: null,
      orderStatus,
      submittedAt,
      resolvedAt: orderStatus === "FAILED" ? submittedAt : null,
      resultDetail,
    };
    const failedProposal: OrderProposal = { ...decision.proposal, status: orderStatus };
    updateProposal(failedProposal);
    appendAuditEvent(
      recordOrder({
        eventId: randomUUID(),
        correlationId,
        occurredAt: submittedAt,
        relatedEntityType: "OrderExecution",
        relatedEntityId: executionId,
        // resultDetail(KIS 원본 오류 메시지)은 자유문이라 숫자 조합이 우연히 계좌번호
        // 오탐 패턴과 겹칠 수 있다 — summary에는 상태만 남기고 원문은 OrderExecution에만 둔다
        // (OrderExecution.resultDetail — 감사 이벤트가 아니라 실행 기록 쪽 책임).
        summary: `주문 제출 ${orderStatus}: ${proposal.side} ${proposal.symbol} ${proposal.quantity}주`,
      }),
    );
    return { outcome: orderStatus === "FAILED" ? "FAILED" : "UNCERTAIN", proposal: failedProposal, execution };
  }
}
