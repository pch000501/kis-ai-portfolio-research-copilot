import { calculatePortfolioSnapshot } from "@/domain/portfolio/calculate-snapshot";
import { KisGateway } from "@/services/kis-gateway";
import type { CashBalance, FxRate, Position } from "@/types/kis-domain";
import type { PortfolioSnapshot } from "@/types/portfolio";

/** MVP는 해외 시장을 미국(US_NASDAQ)으로 한정한다(DECISIONS.md D-001). */
export const OVERSEAS_MARKET = "US_NASDAQ";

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
 */
export async function fetchPortfolioState(): Promise<PortfolioState> {
  const [domesticCash, domesticPositions, overseasCash, overseasPositions, fxRates] = await Promise.all([
    KisGateway.getDomesticCashBalance(),
    KisGateway.getDomesticPositions(),
    KisGateway.getOverseasCashBalance(OVERSEAS_MARKET),
    KisGateway.getOverseasPositions(OVERSEAS_MARKET),
    KisGateway.getFxRates(),
  ]);

  const snapshot = calculatePortfolioSnapshot({
    domesticPositions,
    overseasPositions,
    cashBalances: [domesticCash, overseasCash],
    fxRates,
  });

  return { domesticCash, domesticPositions, overseasCash, overseasPositions, fxRates, snapshot };
}
