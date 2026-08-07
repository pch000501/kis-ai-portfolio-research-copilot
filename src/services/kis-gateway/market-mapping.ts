import type { MarketMappingEntry } from "@/types/kis-domain";

/**
 * FR-12 Market Mapping. MVP는 미국 시장으로 한정한다(DECISIONS.md D-001).
 * 시세용 코드(quoteExchangeCode)와 주문·계좌용 코드(tradingExchangeCode)가
 * 다르다는 사실이 PoC로 실증됐다(docs/06 §16, docs/09 §4) — 절대 하나로 합치지 않는다.
 */
const MARKET_MAPPING_TABLE: Record<string, MarketMappingEntry> = {
  US_NASDAQ: {
    internalMarket: "US_NASDAQ",
    quoteExchangeCode: "NAS",
    tradingExchangeCode: "NASD",
    countryCode: "US",
    currency: "USD",
    timezone: "America/New_York",
  },
};

export class UnmappedMarketError extends Error {}

export function getMarketMapping(internalMarket: string): MarketMappingEntry {
  const entry = MARKET_MAPPING_TABLE[internalMarket];
  if (!entry) {
    throw new UnmappedMarketError(`매핑되지 않은 시장 코드입니다: ${internalMarket}`);
  }
  return entry;
}
