import type { DailyBar } from "@/types/kis-domain";
import type { CandidateEvaluationResult, RuleEvaluation } from "@/types/rule-engine";
import { aggregateRuleResults } from "./aggregate";
import { evaluateDailyVolatility } from "./daily-volatility";
import { evaluateLiquidity } from "./liquidity";
import { evaluateMaxDrawdown } from "./max-drawdown";
import { evaluateMinOrderAmount } from "./min-order-amount";
import { RULE_DEFINITIONS } from "./rule-definitions";
import type { RuleOutcome } from "./types";
import { evaluateWeightDeviation } from "./weight-deviation";

export interface CandidateEvaluationInput {
  internalMarket: string;
  symbol: string;
  /** 현재 비중 (0~1). 보통 PortfolioSnapshot의 버킷 비중에서 유도. */
  currentWeight: number | null;
  /** 목표 비중 (0~1). 아직 미확정이라 대부분 null이 정상이다 (docs/01 4장). */
  targetWeight: number | null;
  estimatedOrderAmountKRW: number | null;
  estimatedOrderQuantity: number | null;
  totalMarketValueKRW: number | null;
  /** 당일 등락률(%). */
  changeRate: number | null;
  /** 최신순 일봉 (20일 평균 거래량 계산용). */
  dailyBars: readonly DailyBar[];
  /** 최대낙폭(%). PortfolioSnapshot.maxDrawdown은 정책 미확정으로 항상 null (docs/01 FR-03 AC). */
  maxDrawdownPct: number | null;
  evaluatedAt: string;
}

function findRuleDefinition(ruleId: string) {
  const definition = RULE_DEFINITIONS.find((r) => r.ruleId === ruleId);
  if (!definition) throw new Error(`알 수 없는 ruleId: ${ruleId}`);
  return definition;
}

function toEvaluation(
  ruleId: string,
  outcome: RuleOutcome,
  context: Pick<CandidateEvaluationInput, "internalMarket" | "symbol" | "evaluatedAt">,
): RuleEvaluation {
  const definition = findRuleDefinition(ruleId);
  return {
    evaluationId: `${ruleId}@${definition.ruleVersion}:${context.internalMarket}:${context.symbol}:${context.evaluatedAt}`,
    ruleId,
    ruleVersion: definition.ruleVersion,
    internalMarket: context.internalMarket,
    symbol: context.symbol,
    resultStatus: outcome.resultStatus,
    reasonCode: outcome.reasonCode,
    detail: outcome.detail,
    evaluatedAt: context.evaluatedAt,
  };
}

/**
 * 한 종목(심볼)에 대해 FR-04의 5개 가설 규칙을 모두 평가하고 최종 상태를 집계한다.
 * 순수 함수 — 외부 호출 없음, 입력이 전부다. AI는 이 결과를 수정할 수 없다(PM_GUIDE 10.3).
 */
export function evaluateCandidate(input: CandidateEvaluationInput): CandidateEvaluationResult {
  const evaluations: RuleEvaluation[] = [
    toEvaluation(
      "RULE-WEIGHT-DEVIATION",
      evaluateWeightDeviation({ currentWeight: input.currentWeight, targetWeight: input.targetWeight }),
      input,
    ),
    toEvaluation(
      "RULE-MIN-ORDER-AMOUNT",
      evaluateMinOrderAmount({
        estimatedOrderAmountKRW: input.estimatedOrderAmountKRW,
        totalMarketValueKRW: input.totalMarketValueKRW,
      }),
      input,
    ),
    toEvaluation("RULE-DAILY-VOLATILITY", evaluateDailyVolatility({ changeRate: input.changeRate }), input),
    toEvaluation(
      "RULE-LIQUIDITY",
      evaluateLiquidity({
        estimatedOrderQuantity: input.estimatedOrderQuantity,
        dailyBars: input.dailyBars,
      }),
      input,
    ),
    toEvaluation("RULE-MAX-DRAWDOWN", evaluateMaxDrawdown({ maxDrawdownPct: input.maxDrawdownPct }), input),
  ];

  return {
    internalMarket: input.internalMarket,
    symbol: input.symbol,
    evaluations,
    overallStatus: aggregateRuleResults(evaluations),
  };
}
