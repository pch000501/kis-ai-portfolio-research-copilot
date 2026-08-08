/**
 * KIS Adapter Gateway가 사용하는 내부 Domain 타입.
 * docs/08-데이터모델정의서.md 를 TypeScript로 옮긴 것이며, 필드는 MVP에서
 * 실제로 채우는 항목으로 한정한다(전체 필드는 docs/08 참조).
 *
 * 원칙(docs/08 §1): 원본-정규화 추적성, retrievedAt 필수, null/누락/실제값 구분(dataStatus),
 * 원통화-KRW 분리.
 */

/** 누락값을 0으로 대체하지 않기 위한 명시적 상태(docs/08 §8). */
export type DataStatus = "OK" | "MISSING" | "INVALID" | "STALE";

export interface MarketMappingEntry {
  internalMarket: string;
  /** 시세 조회용 코드 (예: NAS) */
  quoteExchangeCode: string;
  /** 주문·계좌 조회용 코드 (예: NASD) */
  tradingExchangeCode: string;
  countryCode: string;
  currency: string;
  timezone: string;
}

export interface MarketQuote {
  internalMarket: string;
  symbol: string;
  currency: string;
  price: number | null;
  changeAmount: number | null;
  changeRate: number | null;
  volume: number | null;
  /** 클라이언트 수신 시각. KIS 응답에는 기준시각 필드가 없음(docs/06 16장 실증). */
  retrievedAt: string;
  dataStatus: DataStatus;
  source: string;
  sourceTrId: string;
}

export interface DailyBar {
  internalMarket: string;
  symbol: string;
  tradingDate: string;
  open: number | null;
  high: number | null;
  low: number | null;
  close: number | null;
  volume: number | null;
  retrievedAt: string;
  dataStatus: DataStatus;
  source: string;
  sourceTrId: string;
}

/** 환율. status=HYPOTHESIS 동안은 의존하는 모든 KRW 환산에 경고를 동반해야 한다(docs/08 §3.4). */
export interface FxRate {
  baseCurrency: string;
  quoteCurrency: "KRW";
  rate: number | null;
  rateType: string;
  source: string;
  retrievedAt: string;
  status: "HYPOTHESIS" | "CONFIRMED";
  dataStatus: DataStatus;
}

export interface CashBalance {
  accountRefMasked: string;
  accountProductCode: string;
  currency: string;
  depositAmount: number | null;
  withdrawableAmount: number | null;
  retrievedAt: string;
  dataStatus: DataStatus;
}

export interface Position {
  accountRefMasked: string;
  accountProductCode: string;
  internalMarket: string;
  symbol: string;
  /** 원통화. KRW 환산은 Domain 계산 레이어의 책임이다(docs/07 §3 Portfolio/FX Domain). */
  currency: string;
  positionQuantity: number | null;
  averagePrice: number | null;
  nativeMarketValue: number | null;
  retrievedAt: string;
  dataStatus: DataStatus;
}

export interface BuyableAmount {
  internalMarket: string;
  symbol: string;
  currency: string;
  /** 주문가능 현금/외화 */
  orderableCash: number | null;
  /** 최대 매수 가능 수량 (API가 제공하는 경우만) */
  maxOrderableQuantity: number | null;
  retrievedAt: string;
  dataStatus: DataStatus;
}

/**
 * ETF 시장가-NAV 비교(docs/08 §3.5). 현재 국내 ETF만 지원한다(NAV 비교추이(종목) API가
 * FID_COND_MRKT_DIV_CODE=J 한정, docs/09). 시장가와 NAV가 같은 응답에 실려도 원천
 * 기준시점은 다를 수 있다(NAV는 실시간 재계산, 시장가는 체결 기준) — 이 값에 의존하는
 * 판단은 괴리율의 정상 변동폭과 유의미한 괴리를 구분할 임계값이 아직 없어 가설 상태다.
 */
export interface EtfNav {
  internalMarket: string;
  symbol: string;
  marketPrice: number | null;
  nav: number | null;
  /** (marketPrice - nav) / nav * 100. nav가 0/null이거나 dataStatus≠OK면 null. */
  premiumDiscountPct: number | null;
  retrievedAt: string;
  dataStatus: DataStatus;
  source: string;
  sourceTrId: string;
}
