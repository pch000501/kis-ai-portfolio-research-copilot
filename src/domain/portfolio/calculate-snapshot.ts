import type { CashBalance, FxRate, Position } from "@/types/kis-domain";
import type { PortfolioBucket, PortfolioSnapshot } from "@/types/portfolio";
import { convertToKrw } from "./convert-currency";

export interface PortfolioSnapshotInput {
  domesticPositions: readonly Position[];
  overseasPositions: readonly Position[];
  cashBalances: readonly CashBalance[];
  fxRates: readonly FxRate[];
}

/** KRW 환산 가능한 항목만 합산하고, 하나라도 실패하면 버킷을 미완결로 표시한다. */
function sumToKrwBucket(
  items: ReadonlyArray<{ amount: number | null; currency: string }>,
  fxRates: readonly FxRate[],
): PortfolioBucket {
  let sum = 0;
  let complete = true;

  for (const item of items) {
    const { valueKRW, status } = convertToKrw(item.amount, item.currency, fxRates);
    if (status !== "OK" || valueKRW === null) {
      complete = false;
      continue;
    }
    sum += valueKRW;
  }

  return { valueKRW: sum, complete };
}

/** 여러 retrievedAt(ISO 문자열) 중 가장 오래된 시각을 찾는다(docs/08 §5.1 inputDataAsOf). */
function oldestRetrievedAt(timestamps: readonly string[]): string {
  if (timestamps.length === 0) return new Date().toISOString();
  return timestamps.reduce((oldest, t) => (t < oldest ? t : oldest));
}

/**
 * FR-03 포트폴리오 계산. 순수 함수 — 외부 호출 없음, 입력이 전부다.
 * 비중 합계는 항상 1(±부동소수점 오차)을 검산할 수 있어야 한다(FR-03 AC).
 */
export function calculatePortfolioSnapshot(input: PortfolioSnapshotInput): PortfolioSnapshot {
  const { domesticPositions, overseasPositions, cashBalances, fxRates } = input;

  const domesticStock = sumToKrwBucket(
    domesticPositions.map((p) => ({ amount: p.nativeMarketValue, currency: "KRW" })),
    fxRates,
  );
  const overseasStock = sumToKrwBucket(
    overseasPositions.map((p) => ({ amount: p.nativeMarketValue, currency: p.currency })),
    fxRates,
  );
  const cash = sumToKrwBucket(
    cashBalances.map((c) => ({ amount: c.depositAmount, currency: c.currency })),
    fxRates,
  );

  const totalMarketValueKRW = domesticStock.valueKRW + overseasStock.valueKRW + cash.valueKRW;
  const hasTotal = totalMarketValueKRW > 0;

  const allComplete = domesticStock.complete && overseasStock.complete && cash.complete;
  const dataCompleteness: PortfolioSnapshot["dataCompleteness"] = !hasTotal
    ? "INSUFFICIENT"
    : allComplete
      ? "COMPLETE"
      : "PARTIAL";

  const inputDataAsOf = oldestRetrievedAt([
    ...domesticPositions.map((p) => p.retrievedAt),
    ...overseasPositions.map((p) => p.retrievedAt),
    ...cashBalances.map((c) => c.retrievedAt),
    ...fxRates.map((r) => r.retrievedAt),
  ]);

  return {
    domesticStock,
    overseasStock,
    cash,
    totalMarketValueKRW,
    domesticWeight: hasTotal ? domesticStock.valueKRW / totalMarketValueKRW : null,
    overseasWeight: hasTotal ? overseasStock.valueKRW / totalMarketValueKRW : null,
    cashWeight: hasTotal ? cash.valueKRW / totalMarketValueKRW : null,
    // 계산식·반올림·거래비용·기준시점 정책 미확정 — 임의 생성 금지 (docs/01 FR-03 AC)
    dailyReturn: null,
    cumulativeReturn: null,
    maxDrawdown: null,
    inputDataAsOf,
    calculatedAt: new Date().toISOString(),
    dataCompleteness,
  };
}
