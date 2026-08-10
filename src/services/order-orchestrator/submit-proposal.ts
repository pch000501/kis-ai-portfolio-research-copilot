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
import { fetchPortfolioState, type PortfolioState } from "@/services/portfolio-state";
import { getAllProposals, getProposalById, updateProposal } from "./store";
import type { DataStatus } from "@/types/kis-domain";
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

interface MarketData {
  currency: string;
  price: number | null;
  priceDataStatus: DataStatus;
  changeRate: number | null;
  dailyBars: Parameters<typeof evaluateCandidate>[0]["dailyBars"];
  heldQuantity: number;
  nativeMarketValue: number | null;
  withdrawableDeposit: number | null;
  depositDataStatus: DataStatus;
  fxRateToKrw: number | null;
  accountRefMasked: string;
}

/** portfolioState는 호출자가 이미 fetchPortfolioState()로 한 번 받아온 것을 그대로 넘긴다 —
 * 이 함수 안에서 다시 조회하면 서로 다른 시점의 스냅샷 2개가 섞여 들어갈 수 있다. */
async function gatherMarketData(proposal: OrderProposal, portfolioState: PortfolioState): Promise<MarketData> {
  if (proposal.internalMarket === "KR_EQUITY") {
    const [quote, dailyBars, cashBalance] = await Promise.all([
      KisGateway.getDomesticPrice(proposal.symbol),
      KisGateway.getDomesticDailyBars(proposal.symbol),
      KisGateway.getDomesticCashBalance(),
    ]);
    const existingPosition = portfolioState.domesticPositions.find((p) => p.symbol === proposal.symbol);
    return {
      currency: "KRW",
      price: quote.price,
      priceDataStatus: quote.dataStatus,
      changeRate: quote.changeRate,
      dailyBars,
      heldQuantity: existingPosition?.positionQuantity ?? 0,
      nativeMarketValue: existingPosition?.nativeMarketValue ?? null,
      withdrawableDeposit: cashBalance.withdrawableAmount,
      depositDataStatus: cashBalance.dataStatus,
      fxRateToKrw: 1,
      accountRefMasked: cashBalance.accountRefMasked,
    };
  }

  // US_NASDAQ — 매수·매도 모두 지원(KisGateway.submitOverseasOrder 참고)
  const [quote, dailyBars, cashBalance] = await Promise.all([
    KisGateway.getOverseasPrice(proposal.internalMarket, proposal.symbol),
    KisGateway.getOverseasDailyBars(proposal.internalMarket, proposal.symbol),
    KisGateway.getOverseasCashBalance(proposal.internalMarket),
  ]);
  const existingPosition = portfolioState.overseasPositions.find((p) => p.symbol === proposal.symbol);
  const fxRate = portfolioState.fxRates.find((r) => r.baseCurrency === quote.currency);
  return {
    currency: quote.currency,
    price: quote.price,
    priceDataStatus: quote.dataStatus,
    changeRate: quote.changeRate,
    dailyBars,
    heldQuantity: existingPosition?.positionQuantity ?? 0,
    nativeMarketValue: existingPosition?.nativeMarketValue ?? null,
    withdrawableDeposit: cashBalance.withdrawableAmount,
    depositDataStatus: cashBalance.dataStatus,
    fxRateToKrw: fxRate?.rate ?? null,
    accountRefMasked: cashBalance.accountRefMasked,
  };
}

function formatTradingDateKst(now: Date): string {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(now);
  return parts.replaceAll("-", ""); // en-CA → YYYY-MM-DD
}

/**
 * FR-08 실행 직전 재검사 → 제출. 국내주식(매수·매도) + 해외(나스닥/뉴욕/아멕스, 매수·매도)를
 * 지원한다(2026-08-10 P2 PoC 범위, KisGateway.submitOverseasOrder 주석 참고). 해외 매도는
 * 문헌 교차검증만 됐고 실제 실행은 미국 시장 운영시간에 확인 예정이다. 알려진 gap: 미체결
 * 조회 API가 모의에서 미확정이라 pendingOrderCount는 항상 0으로 취급한다(docs/09 §8).
 * 매도의 경우 sellableQuantity는 확정된 매도가능수량조회 API가 없어 보유수량으로 대체
 * 추정한다(docs/09 3장 — 모의 매도가능수량조회 NOT_SUPPORTED).
 */
export async function submitProposal(proposalId: string, correlationId: string): Promise<SubmitProposalResult> {
  const proposal = getProposalById(proposalId);
  if (!proposal) return { outcome: "NOT_FOUND" };

  if (proposal.internalMarket !== "KR_EQUITY" && proposal.internalMarket !== "US_NASDAQ") {
    throw new Error(`submitProposal이 지원하지 않는 시장: ${proposal.internalMarket}`);
  }

  const portfolioState = await fetchPortfolioState();
  const market = await gatherMarketData(proposal, portfolioState);
  const totalMarketValueKRW = portfolioState.snapshot.totalMarketValueKRW;
  // market.nativeMarketValue는 원통화(해외면 USD)다 — KRW 환산 없이 그대로 나누면 통화가
  // 섞여 비중이 실제보다 훨씬 작게(대략 1/환율) 계산된다(2026-08-10 해외 매도 테스트로 발견,
  // 위 예수금 KRW 환산 버그와 같은 종류). fxRateToKrw로 환산한 뒤 비중을 구한다.
  const nativeMarketValueKrw =
    market.nativeMarketValue !== null && market.fxRateToKrw !== null ? market.nativeMarketValue * market.fxRateToKrw : null;
  const currentWeight = totalMarketValueKRW > 0 && nativeMarketValueKrw !== null ? nativeMarketValueKrw / totalMarketValueKRW : 0;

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
    changeRate: market.changeRate,
    dailyBars: market.dailyBars,
    maxDrawdownPct: portfolioState.snapshot.maxDrawdown,
    evaluatedAt,
  });

  const marketStatus = determineKrxMarketStatus(new Date());
  // proposal.estimatedAmount는 항상 KRW 환산값이다(size-order.ts estimatedAmountKRW 유래) —
  // evaluatePreflight의 withdrawableDeposit도 같은 단위(KRW)여야 비교가 성립한다. 해외
  // 예수금(원통화 USD 등)을 그대로 넘기면 통화가 섞인 채 비교돼 "예수금 부족"으로 항상
  // 오판된다(2026-08-10 테스트로 발견) — 여기서 KRW로 환산한 뒤 넘긴다.
  const withdrawableDepositKrw =
    market.withdrawableDeposit !== null && market.fxRateToKrw !== null
      ? market.withdrawableDeposit * market.fxRateToKrw
      : null;

  const preflightSnapshotId = randomUUID();
  const snapshot = evaluatePreflight({
    preflightSnapshotId,
    proposal,
    currency: market.currency,
    price: { value: market.price, dataStatus: market.priceDataStatus },
    fxRate: market.currency === "KRW" ? null : { value: market.fxRateToKrw, dataStatus: market.fxRateToKrw !== null ? "OK" : "MISSING" },
    withdrawableDeposit: { value: withdrawableDepositKrw, dataStatus: withdrawableDepositKrw !== null ? market.depositDataStatus : "MISSING" },
    sellableQuantity: market.heldQuantity,
    pendingOrderCount: 0, // 알려진 gap — 미체결 조회 미확정(docs/09 §8)
    marketStatus,
    ruleReevaluationStatus: reevaluation.overallStatus,
    checkedAt: evaluatedAt,
  });

  appendAuditEvent(recordPreflight({ eventId: randomUUID(), correlationId, occurredAt: evaluatedAt, snapshot }));

  const tradingDate = formatTradingDateKst(new Date());
  const idempotencyKey = buildIdempotencyKey({
    tradingDate,
    accountRefMasked: market.accountRefMasked,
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
          accountRefMasked: market.accountRefMasked,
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
  if (market.price === null) {
    throw new Error("가격 재조회 결과가 null인데 재검사를 통과함 — evaluatePreflight 로직 점검 필요");
  }

  try {
    const result =
      proposal.internalMarket === "KR_EQUITY"
        ? await KisGateway.submitDomesticOrder(proposal.side, proposal.symbol, proposal.quantity, market.price)
        : await KisGateway.submitOverseasOrder(proposal.side, proposal.internalMarket, proposal.symbol, proposal.quantity, market.price);
    const submittedPrice = "submittedPriceKrw" in result ? `${result.submittedPriceKrw}원` : `${result.submittedPriceUsd.toFixed(2)}USD`;
    const execution: OrderExecution = {
      executionId,
      preflightSnapshotId,
      idempotencyKey,
      environment: "virtual",
      brokerOrderId: result.brokerOrderId,
      orderStatus: "SUBMITTED",
      submittedAt: result.submittedAt,
      resolvedAt: null,
      resultDetail: `지정가 ${submittedPrice}으로 제출`,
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
        summary: `주문 제출: ${proposal.side} ${proposal.internalMarket}/${proposal.symbol} ${proposal.quantity}주`,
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
        summary: `주문 제출 ${orderStatus}: ${proposal.side} ${proposal.internalMarket}/${proposal.symbol} ${proposal.quantity}주`,
      }),
    );
    return { outcome: orderStatus === "FAILED" ? "FAILED" : "UNCERTAIN", proposal: failedProposal, execution };
  }
}
