import { randomUUID } from "node:crypto";
import { buildBriefingInput } from "@/domain/ai-copilot/briefing-input";
import { createBriefing } from "@/domain/ai-copilot/create-briefing";
import { generateTemplateBriefing, TEMPLATE_GENERATOR_VERSION } from "@/domain/ai-copilot/generate-template-briefing";
import { recordAiBriefing, recordCalculation, recordQuery, recordRuleEvaluation } from "@/domain/audit-log/record-helpers";
import { convertToKrw } from "@/domain/portfolio/convert-currency";
import { calculatePortfolioSnapshot } from "@/domain/portfolio/calculate-snapshot";
import { evaluateCandidate } from "@/domain/rule-engine/evaluate-candidate";
import { KisGateway } from "@/services/kis-gateway";
import { appendAuditEvent } from "@/services/audit-log/store";
import type { AIBriefing } from "@/types/ai-briefing";
import type { CandidateEvaluationResult } from "@/types/rule-engine";
import type { PortfolioSnapshot } from "@/types/portfolio";

/** MVP는 해외 시장을 미국(US_NASDAQ)으로 한정한다(DECISIONS.md D-001). */
const OVERSEAS_MARKET = "US_NASDAQ";

export interface MorningBriefResult {
  correlationId: string;
  snapshot: PortfolioSnapshot;
  candidateEvaluations: readonly CandidateEvaluationResult[];
  briefing: AIBriefing;
}

/**
 * US-01 Morning Brief. KIS Adapter Gateway → Portfolio/FX Domain → Rule Engine → AI Copilot
 * → Audit Log를 하나의 흐름으로 엮는다(docs/07 §5.1). 이 함수 자체는 I/O를 하므로 순수
 * 함수가 아니다 — 각 단계의 실제 계산/판정 로직은 이미 순수 함수인 도메인 모듈에 있고,
 * 여기서는 그 결과를 조립하고 감사 이벤트만 기록한다.
 *
 * 시세·일봉 조회는 포함하지 않는다 — 그 결과로 후보 평가의 급변동/유동성 규칙은 현재
 * 항상 INSUFFICIENT_DATA다(정직한 현재 상태이지 버그가 아니다). 목표 비중과 최대낙폭
 * 계산 정책이 아직 미확정이라(docs/01 4장, FR-03 AC) 비중이탈/손실제한 규칙도 마찬가지다.
 */
export async function buildMorningBrief(correlationId: string): Promise<MorningBriefResult> {
  const [domesticCash, domesticPositions, overseasCash, overseasPositions, fxRates] = await Promise.all([
    KisGateway.getDomesticCashBalance(),
    KisGateway.getDomesticPositions(),
    KisGateway.getOverseasCashBalance(OVERSEAS_MARKET),
    KisGateway.getOverseasPositions(OVERSEAS_MARKET),
    KisGateway.getFxRates(),
  ]);

  appendAuditEvent(
    recordQuery({
      eventId: randomUUID(),
      correlationId,
      occurredAt: new Date().toISOString(),
      source: "KIS Gateway (VTTC8434R, VTTS3012R, VTRP6504R)",
      relatedEntityId: "morning-brief-fetch",
      summary: "국내·해외 잔고/보유종목/환율 조회 완료",
    }),
  );

  const snapshot = calculatePortfolioSnapshot({
    domesticPositions,
    overseasPositions,
    cashBalances: [domesticCash, overseasCash],
    fxRates,
  });

  appendAuditEvent(
    recordCalculation({
      eventId: randomUUID(),
      correlationId,
      occurredAt: new Date().toISOString(),
      snapshot,
    }),
  );

  const evaluatedAt = new Date().toISOString();
  const candidateEvaluations = [...domesticPositions, ...overseasPositions].map((position) => {
    const { valueKRW } = convertToKrw(position.nativeMarketValue, position.currency, fxRates);
    const currentWeight =
      valueKRW !== null && snapshot.totalMarketValueKRW > 0 ? valueKRW / snapshot.totalMarketValueKRW : null;

    return evaluateCandidate({
      internalMarket: position.internalMarket,
      symbol: position.symbol,
      currentWeight,
      targetWeight: null, // 목표 비중 미확정 (docs/01 4장)
      estimatedOrderAmountKRW: null, // 주문 규모 산정은 US-02 후보 검토 흐름의 책임
      estimatedOrderQuantity: null,
      totalMarketValueKRW: snapshot.totalMarketValueKRW,
      changeRate: null, // Morning Brief는 시세 조회를 포함하지 않음
      dailyBars: [],
      maxDrawdownPct: snapshot.maxDrawdown, // 항상 null (FR-03 AC)
      evaluatedAt,
    });
  });

  for (const candidate of candidateEvaluations) {
    for (const evaluation of candidate.evaluations) {
      appendAuditEvent(
        recordRuleEvaluation({ eventId: randomUUID(), correlationId, occurredAt: evaluatedAt, evaluation }),
      );
    }
  }

  const briefingInput = buildBriefingInput(correlationId, snapshot, candidateEvaluations);
  const briefing = createBriefing({
    briefingId: randomUUID(),
    modelVersion: TEMPLATE_GENERATOR_VERSION,
    promptVersion: TEMPLATE_GENERATOR_VERSION,
    input: briefingInput,
    raw: generateTemplateBriefing(briefingInput),
    generatedAt: new Date().toISOString(),
  });

  appendAuditEvent(recordAiBriefing({ eventId: randomUUID(), occurredAt: briefing.generatedAt, briefing }));

  return { correlationId, snapshot, candidateEvaluations, briefing };
}
