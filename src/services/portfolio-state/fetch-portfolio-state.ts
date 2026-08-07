import { calculateMaxDrawdown } from "@/domain/portfolio/calculate-max-drawdown";
import { calculatePortfolioSnapshot } from "@/domain/portfolio/calculate-snapshot";
import { KisGateway } from "@/services/kis-gateway";
import { appendPortfolioValueObservation, getPortfolioValueHistory } from "@/services/portfolio-history";
import type { CashBalance, FxRate, Position } from "@/types/kis-domain";
import type { PortfolioSnapshot } from "@/types/portfolio";

/** MVP는 해외 시장을 미국(US_NASDAQ)으로 한정한다(DECISIONS.md D-001). */
export const OVERSEAS_MARKET = "US_NASDAQ";

/** MDD 관측 이력 조회창(가설, calculate-max-drawdown.ts 정책의 일부). */
const MAX_DRAWDOWN_LOOKBACK_DAYS = 30;

export interface PortfolioState {
  domesticCash: CashBalance;
  domesticPositions: readonly Position[];
  overseasCash: CashBalance;
  overseasPositions: readonly Position[];
  fxRates: readonly FxRate[];
  snapshot: PortfolioSnapshot;
}

/**
 * Gateway에서 잔고·보유종목·환율을 조회하고 PortfolioSnapshot을 계산한다.
 * build-morning-brief.ts와 order-review 서비스가 공유하는 조회 로직 — 중복 호출을
 * 피하려고 분리했다(FR-01/FR-02/FR-03).
 *
 * calculatePortfolioSnapshot() 자체는 순수 함수라 이력에 접근할 수 없으므로 maxDrawdown을
 * 항상 null로 반환한다. 여기(불순 함수 계층)에서 현재 평가금액을 이력에 추가하고, 그 이력으로
 * MDD를 계산해 스냅샷에 덮어쓴다. 데이터가 불충분(INSUFFICIENT)하면 이력에 남기지 않는다 —
 * 일시적 조회 실패로 총액이 0으로 보이는 순간을 진짜 폭락처럼 기록하지 않기 위함이다.
 */
export async function fetchPortfolioState(): Promise<PortfolioState> {
  const [domesticCash, domesticPositions, overseasCash, overseasPositions, fxRates] = await Promise.all([
    KisGateway.getDomesticCashBalance(),
    KisGateway.getDomesticPositions(),
    KisGateway.getOverseasCashBalance(OVERSEAS_MARKET),
    KisGateway.getOverseasPositions(OVERSEAS_MARKET),
    KisGateway.getFxRates(),
  ]);

  const baseSnapshot = calculatePortfolioSnapshot({
    domesticPositions,
    overseasPositions,
    cashBalances: [domesticCash, overseasCash],
    fxRates,
  });

  if (baseSnapshot.dataCompleteness !== "INSUFFICIENT") {
    appendPortfolioValueObservation({
      observedAt: baseSnapshot.calculatedAt,
      totalMarketValueKRW: baseSnapshot.totalMarketValueKRW,
    });
  }

  const maxDrawdown = calculateMaxDrawdown(getPortfolioValueHistory(MAX_DRAWDOWN_LOOKBACK_DAYS));
  const snapshot: PortfolioSnapshot = { ...baseSnapshot, maxDrawdown };

  return { domesticCash, domesticPositions, overseasCash, overseasPositions, fxRates, snapshot };
}
