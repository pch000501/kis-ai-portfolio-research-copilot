import { describe, expect, it } from "vitest";
import { calculatePortfolioSnapshot } from "@/domain/portfolio/calculate-snapshot";
import type { CashBalance, FxRate, Position } from "@/types/kis-domain";

const T1 = "2026-08-08T00:00:00.000Z";
const T2 = "2026-08-08T01:00:00.000Z";

function domesticCash(amount: number, retrievedAt = T1): CashBalance {
  return {
    accountRefMasked: "****0000",
    accountProductCode: "01",
    currency: "KRW",
    depositAmount: amount,
    withdrawableAmount: amount,
    retrievedAt,
    dataStatus: "OK",
  };
}

function overseasPosition(nativeMarketValue: number, currency = "USD", retrievedAt = T1): Position {
  return {
    accountRefMasked: "****0000",
    accountProductCode: "01",
    internalMarket: "US_NASDAQ",
    symbol: "AAPL",
    currency,
    positionQuantity: 1,
    averagePrice: nativeMarketValue,
    nativeMarketValue,
    retrievedAt,
    dataStatus: "OK",
  };
}

const usdRate: FxRate = {
  baseCurrency: "USD",
  quoteCurrency: "KRW",
  rate: 1400,
  rateType: "frst_bltn_exrt",
  source: "test",
  retrievedAt: T2,
  status: "HYPOTHESIS",
  dataStatus: "OK",
};

describe("calculatePortfolioSnapshot", () => {
  it("현금만 있는 계좌는 cashWeight=1이고 COMPLETE다 (실제 테스트 계좌 상태와 동일)", () => {
    const snapshot = calculatePortfolioSnapshot({
      domesticPositions: [],
      overseasPositions: [],
      cashBalances: [domesticCash(10_000_000)],
      fxRates: [],
    });

    expect(snapshot.totalMarketValueKRW).toBe(10_000_000);
    expect(snapshot.cashWeight).toBe(1);
    expect(snapshot.domesticWeight).toBe(0);
    expect(snapshot.overseasWeight).toBe(0);
    expect(snapshot.dataCompleteness).toBe("COMPLETE");
    // 반환/MDD는 정책 미확정이라 항상 null (docs/01 FR-03 AC)
    expect(snapshot.dailyReturn).toBeNull();
    expect(snapshot.maxDrawdown).toBeNull();
  });

  it("비중 합계는 항상 1로 검산된다 (FR-03 AC)", () => {
    const snapshot = calculatePortfolioSnapshot({
      domesticPositions: [],
      overseasPositions: [overseasPosition(1000)],
      cashBalances: [domesticCash(9_000_000)],
      fxRates: [usdRate],
    });

    const sum = (snapshot.domesticWeight ?? 0) + (snapshot.overseasWeight ?? 0) + (snapshot.cashWeight ?? 0);
    expect(sum).toBeCloseTo(1, 10);
  });

  it("환율이 없는 해외 포지션이 있으면 PARTIAL로 표시하고 0으로 대체하지 않는다", () => {
    const snapshot = calculatePortfolioSnapshot({
      domesticPositions: [],
      overseasPositions: [overseasPosition(1000, "JPY")], // JPY 환율 없음
      cashBalances: [domesticCash(1_000_000)],
      fxRates: [usdRate],
    });

    expect(snapshot.overseasStock.complete).toBe(false);
    expect(snapshot.overseasStock.valueKRW).toBe(0);
    expect(snapshot.dataCompleteness).toBe("PARTIAL");
  });

  it("아무 데이터도 없으면 INSUFFICIENT이고 비중은 null이다(0%로 표시하지 않음)", () => {
    const snapshot = calculatePortfolioSnapshot({
      domesticPositions: [],
      overseasPositions: [],
      cashBalances: [],
      fxRates: [],
    });

    expect(snapshot.totalMarketValueKRW).toBe(0);
    expect(snapshot.dataCompleteness).toBe("INSUFFICIENT");
    expect(snapshot.domesticWeight).toBeNull();
    expect(snapshot.overseasWeight).toBeNull();
    expect(snapshot.cashWeight).toBeNull();
  });

  it("inputDataAsOf는 입력 중 가장 오래된 retrievedAt이다(데이터 신선도 추적)", () => {
    const snapshot = calculatePortfolioSnapshot({
      domesticPositions: [],
      overseasPositions: [overseasPosition(1000, "USD", T2)],
      cashBalances: [domesticCash(1_000_000, T1)],
      fxRates: [usdRate],
    });

    expect(snapshot.inputDataAsOf).toBe(T1);
  });
});
