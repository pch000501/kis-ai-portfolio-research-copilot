/**
 * 최대낙폭(MDD) 계산 정책 (가설, docs/01 FR-03 AC — Rule Engine 임계값과 동일하게
 * HYPOTHESIS 취급, 승인 전에는 운영 확정 기준으로 쓰지 않는다).
 *
 * 정책: 총 평가금액 관측 이력(호출자가 최근 N일로 필터링해 전달)에서, 시간순 이동 고점
 * 대비 각 관측치의 하락률 중 가장 큰 값을 최대낙폭으로 삼는다. 관측치가 하루에 여러 번
 * 쌓일 수 있다는 단순화를 그대로 두었다 — 일별 종가 기준이 아니라 조회 시점마다 기록되므로
 * 장중 변동을 낙폭으로 셀 수 있다(알려진 한계, 승인 시 재검토 대상).
 */
export interface PortfolioValueObservation {
  observedAt: string;
  totalMarketValueKRW: number;
}

/** 관측치가 2개 미만이면 계산할 수 없다 — 0으로 대체하지 않고 null을 반환한다. */
export function calculateMaxDrawdown(observations: readonly PortfolioValueObservation[]): number | null {
  if (observations.length < 2) return null;

  const sorted = [...observations].sort((a, b) => (a.observedAt < b.observedAt ? -1 : a.observedAt > b.observedAt ? 1 : 0));

  let runningMax = sorted[0].totalMarketValueKRW;
  let maxDrawdownPct = 0;

  for (const observation of sorted) {
    if (observation.totalMarketValueKRW > runningMax) {
      runningMax = observation.totalMarketValueKRW;
    }
    if (runningMax > 0) {
      const drawdownPct = ((observation.totalMarketValueKRW - runningMax) / runningMax) * 100;
      if (drawdownPct < maxDrawdownPct) {
        maxDrawdownPct = drawdownPct;
      }
    }
  }

  return maxDrawdownPct;
}
