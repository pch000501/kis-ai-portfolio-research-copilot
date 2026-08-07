import type { FxRate } from "@/types/kis-domain";
import type { KrwConversionResult } from "@/types/portfolio";

/**
 * 원통화 금액을 KRW로 환산한다(FR-02). 순수 함수 — 외부 호출 없음.
 * 환율이 없거나 유효하지 않으면 null을 반환하고, 절대 0으로 대체하지 않는다
 * (PM_GUIDE.md 7.2, docs/08 §1).
 */
export function convertToKrw(
  amount: number | null,
  currency: string,
  fxRates: readonly FxRate[],
): KrwConversionResult {
  if (amount === null) {
    return { valueKRW: null, status: "MISSING" };
  }
  if (currency === "KRW") {
    return { valueKRW: amount, status: "OK" };
  }

  const fx = fxRates.find((r) => r.baseCurrency === currency);
  if (!fx || fx.rate === null || fx.dataStatus !== "OK") {
    return { valueKRW: null, status: "MISSING" };
  }

  return { valueKRW: amount * fx.rate, status: "OK" };
}
