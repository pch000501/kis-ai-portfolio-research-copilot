/**
 * Portfolio/FX 계산 결과 타입 (docs/08 §5.1 PortfolioSnapshot을 구현 범위에 맞게 축소).
 *
 * dailyReturn/cumulativeReturn/maxDrawdown은 계산식·반올림·거래비용·기준시점 정책이
 * 아직 미확정이라(docs/01 FR-03 AC) 이 구현에서는 항상 null이며, 값을 임의로 만들지 않는다.
 */
import type { DataStatus } from "./kis-domain";

/** 국내주식/해외주식/현금 세 버킷 중 하나의 합산 결과. */
export interface PortfolioBucket {
  valueKRW: number;
  /** false면 구성요소 중 일부가 MISSING이라 valueKRW가 과소평가됐을 수 있음. */
  complete: boolean;
}

export interface PortfolioSnapshot {
  domesticStock: PortfolioBucket;
  overseasStock: PortfolioBucket;
  cash: PortfolioBucket;

  totalMarketValueKRW: number;
  /** 총 평가금액이 0이거나 계산 불가능하면 비중은 null(0%로 표시하지 않는다). */
  domesticWeight: number | null;
  overseasWeight: number | null;
  cashWeight: number | null;

  dailyReturn: null;
  cumulativeReturn: null;
  maxDrawdown: null;

  /** 계산에 사용된 입력 중 가장 오래된 retrievedAt (docs/08 §5.1). */
  inputDataAsOf: string;
  calculatedAt: string;
  dataCompleteness: "COMPLETE" | "PARTIAL" | "INSUFFICIENT";
}

export interface KrwConversionResult {
  valueKRW: number | null;
  status: DataStatus;
}
