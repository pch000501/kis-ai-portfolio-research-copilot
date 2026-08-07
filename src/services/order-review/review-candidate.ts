import { randomUUID } from "node:crypto";
import { createProposal } from "@/domain/order-orchestrator/propose";
import { sizeOrder } from "@/domain/order-orchestrator/size-order";
import { recordOrder, recordRuleEvaluation } from "@/domain/audit-log/record-helpers";
import { convertToKrw } from "@/domain/portfolio/convert-currency";
import { evaluateCandidate } from "@/domain/rule-engine/evaluate-candidate";
import { appendAuditEvent } from "@/services/audit-log/store";
import { KisGateway } from "@/services/kis-gateway";
import { appendProposal } from "@/services/order-orchestrator/store";
import { fetchPortfolioState } from "@/services/portfolio-state";
import type { CandidateEvaluationResult } from "@/types/rule-engine";
import type { OrderProposal } from "@/types/order";

export interface ReviewCandidateInput {
  /** MVP 지원 시장만: "KR_EQUITY" 또는 "US_NASDAQ"(DECISIONS.md D-001). */
  internalMarket: string;
  symbol: string;
  /** 목표 비중은 아직 시스템에 확정되어 있지 않다(docs/01 4장) — 검토 목적의 가설 입력이다. */
  targetWeight: number;
  correlationId: string;
}

export type ReviewCandidateResult =
  | { outcome: "PROPOSAL_CREATED"; evaluation: CandidateEvaluationResult; proposal: OrderProposal }
  | { outcome: "NOT_CANDIDATE"; evaluation: CandidateEvaluationResult }
  | { outcome: "NOT_SIZEABLE"; evaluation: CandidateEvaluationResult };

/**
 * US-02 리밸런싱 후보 검토. 실제 계좌·시세를 조회해 사용자가 입력한 가설 목표 비중을
 * Rule Engine으로 검증하고, CANDIDATE로 확정되면 주문안을 만든다(docs/02 US-02 AC:
 * "목표 비중이 승인되지 않았다면 후보를 확정하지 않는다" — 여기서 그 승인 이전 단계를
 * 사용자가 입력으로 대신한다는 점을 UI에 명시해야 한다).
 *
 * 사이징은 2단계로 한다: (1) 비중 편차만으로 잠정 수량을 산정하고, (2) 그 잠정 수량을
 * min-order-amount/liquidity 규칙 입력으로 넣어 5개 규칙을 전부 재평가한다 — Rule Engine이
 * "이 정도 크기의 주문이 안전한가"까지 판단하게 하기 위함이다.
 */
export async function reviewCandidate(input: ReviewCandidateInput): Promise<ReviewCandidateResult> {
  const { domesticPositions, overseasPositions, fxRates, snapshot } = await fetchPortfolioState();

  const isDomestic = input.internalMarket === "KR_EQUITY";
  const positions = isDomestic ? domesticPositions : overseasPositions;
  const existingPosition = positions.find((position) => position.symbol === input.symbol);

  const [quote, dailyBars] = await Promise.all([
    isDomestic ? KisGateway.getDomesticPrice(input.symbol) : KisGateway.getOverseasPrice(input.internalMarket, input.symbol),
    isDomestic
      ? KisGateway.getDomesticDailyBars(input.symbol)
      : KisGateway.getOverseasDailyBars(input.internalMarket, input.symbol),
  ]);

  const heldQuantity = existingPosition?.positionQuantity ?? 0;

  // 보유하지 않으면 현재 비중은 0이다 — 확인된 값이지 누락이 아니다.
  let currentWeight: number | null = 0;
  if (existingPosition) {
    const { valueKRW } = convertToKrw(existingPosition.nativeMarketValue, existingPosition.currency, fxRates);
    currentWeight = valueKRW !== null && snapshot.totalMarketValueKRW > 0 ? valueKRW / snapshot.totalMarketValueKRW : null;
  }

  const fxRateToKrw =
    quote.currency === "KRW" ? 1 : (fxRates.find((rate) => rate.baseCurrency === quote.currency)?.rate ?? null);

  const provisionalSizing =
    currentWeight !== null && quote.price !== null && fxRateToKrw !== null
      ? sizeOrder({
          currentWeight,
          targetWeight: input.targetWeight,
          totalMarketValueKRW: snapshot.totalMarketValueKRW,
          priceNative: quote.price,
          fxRateToKrw,
          heldQuantity,
        })
      : null;

  const evaluatedAt = new Date().toISOString();
  const evaluation = evaluateCandidate({
    internalMarket: input.internalMarket,
    symbol: input.symbol,
    currentWeight,
    targetWeight: input.targetWeight,
    estimatedOrderAmountKRW: provisionalSizing?.estimatedAmountKRW ?? null,
    estimatedOrderQuantity: provisionalSizing?.quantity ?? null,
    totalMarketValueKRW: snapshot.totalMarketValueKRW,
    changeRate: quote.changeRate,
    dailyBars,
    maxDrawdownPct: snapshot.maxDrawdown,
    evaluatedAt,
  });

  for (const ruleEvaluation of evaluation.evaluations) {
    appendAuditEvent(
      recordRuleEvaluation({
        eventId: randomUUID(),
        correlationId: input.correlationId,
        occurredAt: evaluatedAt,
        evaluation: ruleEvaluation,
      }),
    );
  }

  if (evaluation.overallStatus !== "CANDIDATE") {
    return { outcome: "NOT_CANDIDATE", evaluation };
  }
  if (!provisionalSizing) {
    return { outcome: "NOT_SIZEABLE", evaluation };
  }

  const proposal = createProposal({
    proposalId: randomUUID(),
    evaluationId: evaluation.evaluations[0].evaluationId,
    internalMarket: input.internalMarket,
    symbol: input.symbol,
    side: provisionalSizing.side,
    orderType: "MARKET", // 주문 유형 미확정 — MVP는 시장가로 표시(가설, docs/08 §6.1)
    quantity: provisionalSizing.quantity,
    estimatedAmount: provisionalSizing.estimatedAmountKRW,
    postOrderWeight: provisionalSizing.postOrderWeight,
    blockingConditions: [],
    createdAt: new Date().toISOString(),
  });

  appendProposal(proposal);
  appendAuditEvent(
    recordOrder({
      eventId: randomUUID(),
      correlationId: input.correlationId,
      occurredAt: proposal.createdAt,
      relatedEntityType: "OrderProposal",
      relatedEntityId: proposal.proposalId,
      summary: `주문안 생성: ${proposal.side} ${proposal.symbol} ${proposal.quantity}주`,
    }),
  );

  return { outcome: "PROPOSAL_CREATED", evaluation, proposal };
}
