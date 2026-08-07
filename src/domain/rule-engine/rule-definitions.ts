import type { RuleDefinition } from "@/types/rule-engine";

/**
 * 규칙 메타데이터 (docs/08 §5.2). 모든 임계값은 MVP 검증용 가설이며 미확정이다
 * (docs/01 FR-04, PM_GUIDE 10.2). 승인 전에는 운영 주문의 확정 기준으로 사용하지 않는다.
 */
export const RULE_DEFINITIONS: readonly RuleDefinition[] = [
  {
    ruleId: "RULE-WEIGHT-DEVIATION",
    ruleVersion: "0.1-hypothesis",
    purpose: "목표 비중과 현재 비중의 차이가 임계값 이상이면 리밸런싱 후보로 판단한다.",
    inputFields: ["currentWeight", "targetWeight"],
    thresholds: { deviationThresholdPct: 5 },
    effectiveFrom: "2026-08-07",
    approvalStatus: "HYPOTHESIS",
  },
  {
    ruleId: "RULE-MIN-ORDER-AMOUNT",
    ruleVersion: "0.1-hypothesis",
    purpose: "예상 주문금액이 총 평가금액의 최소 비율 미만이면 실효성이 낮아 보류한다.",
    inputFields: ["estimatedOrderAmountKRW", "totalMarketValueKRW"],
    thresholds: { minOrderAmountPct: 2 },
    effectiveFrom: "2026-08-07",
    approvalStatus: "HYPOTHESIS",
  },
  {
    ruleId: "RULE-DAILY-VOLATILITY",
    ruleVersion: "0.1-hypothesis",
    purpose: "당일 등락률이 임계값 이상이면 급변동 경고를 발생시킨다.",
    inputFields: ["changeRate"],
    thresholds: { dailyVolatilityThresholdPct: 3 },
    effectiveFrom: "2026-08-07",
    approvalStatus: "HYPOTHESIS",
  },
  {
    ruleId: "RULE-LIQUIDITY",
    ruleVersion: "0.1-hypothesis",
    purpose: "예상 주문수량이 20일 평균 거래량 대비 임계 비율을 초과하면 유동성 경고를 발생시킨다.",
    inputFields: ["estimatedOrderQuantity", "dailyBars(20)"],
    thresholds: { liquidityRatioThresholdPct: 50 },
    effectiveFrom: "2026-08-07",
    approvalStatus: "HYPOTHESIS",
  },
  {
    ruleId: "RULE-MAX-DRAWDOWN",
    ruleVersion: "0.1-hypothesis",
    purpose: "최대낙폭이 경고/차단 임계값 이하로 내려가면 각각 경고 또는 차단한다.",
    inputFields: ["maxDrawdownPct"],
    thresholds: { warnThresholdPct: -7, blockThresholdPct: -10 },
    effectiveFrom: "2026-08-07",
    approvalStatus: "HYPOTHESIS",
  },
] as const;
