import type {
  CashBalance,
  DailyBar,
  DataStatus,
  FxRate,
  MarketQuote,
} from "@/types/kis-domain";
import type { KisAccount } from "./env";
import type {
  DomesticBalanceRawSchema,
  DomesticBuyableRawSchema,
  DomesticDailyChartRawSchema,
  DomesticPriceRawSchema,
  OverseasBalanceRawSchema,
  OverseasBuyableRawSchema,
  OverseasDailyChartRawSchema,
  OverseasPriceRawSchema,
  PresentBalanceRawSchema,
} from "./schemas";
import type { z } from "zod";

/**
 * 원본 문자열 숫자를 파싱한다. 실패하거나 없으면 null을 반환하고
 * 절대 0으로 대체하지 않는다(PM_GUIDE.md 7.2, docs/08 §1).
 */
function toNumberOrNull(value: string | undefined): number | null {
  if (value === undefined || value.trim() === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function statusFor(value: number | null): DataStatus {
  return value === null ? "MISSING" : "OK";
}

/** 계좌번호는 뒤 4자리만 남기고 마스킹한다(docs/08 §1, FR-09). */
export function maskAccount(account: KisAccount): string {
  return `****${account.cano.slice(-4)}`;
}

export function normalizeDomesticPrice(
  raw: z.infer<typeof DomesticPriceRawSchema>,
  internalMarket: string,
  symbol: string,
  retrievedAt: string,
): MarketQuote {
  const price = toNumberOrNull(raw.output.stck_prpr);
  return {
    internalMarket,
    symbol,
    currency: "KRW",
    price,
    changeAmount: toNumberOrNull(raw.output.prdy_vrss),
    changeRate: toNumberOrNull(raw.output.prdy_ctrt),
    volume: toNumberOrNull(raw.output.acml_vol),
    retrievedAt,
    dataStatus: statusFor(price),
    source: "KIS Open API",
    sourceTrId: "FHKST01010100",
  };
}

export function normalizeOverseasPrice(
  raw: z.infer<typeof OverseasPriceRawSchema>,
  internalMarket: string,
  symbol: string,
  currency: string,
  retrievedAt: string,
): MarketQuote {
  const price = toNumberOrNull(raw.output.last);
  return {
    internalMarket,
    symbol,
    currency,
    price,
    changeAmount: toNumberOrNull(raw.output.diff),
    changeRate: toNumberOrNull(raw.output.rate),
    volume: toNumberOrNull(raw.output.tvol),
    retrievedAt,
    dataStatus: statusFor(price),
    source: "KIS Open API",
    sourceTrId: "HHDFS00000300",
  };
}

export function normalizeDomesticDailyBars(
  raw: z.infer<typeof DomesticDailyChartRawSchema>,
  internalMarket: string,
  symbol: string,
  retrievedAt: string,
): DailyBar[] {
  return raw.output2.map((row) => {
    const close = toNumberOrNull(row.stck_clpr);
    return {
      internalMarket,
      symbol,
      tradingDate: row.stck_bsop_date,
      open: toNumberOrNull(row.stck_oprc),
      high: toNumberOrNull(row.stck_hgpr),
      low: toNumberOrNull(row.stck_lwpr),
      close,
      volume: toNumberOrNull(row.acml_vol),
      retrievedAt,
      dataStatus: statusFor(close),
      source: "KIS Open API",
      sourceTrId: "FHKST03010100",
    };
  });
}

export function normalizeOverseasDailyBars(
  raw: z.infer<typeof OverseasDailyChartRawSchema>,
  internalMarket: string,
  symbol: string,
  retrievedAt: string,
): DailyBar[] {
  return raw.output2.map((row) => {
    const close = toNumberOrNull(row.ovrs_nmix_prpr);
    return {
      internalMarket,
      symbol,
      tradingDate: row.stck_bsop_date,
      open: toNumberOrNull(row.ovrs_nmix_oprc),
      high: toNumberOrNull(row.ovrs_nmix_hgpr),
      low: toNumberOrNull(row.ovrs_nmix_lwpr),
      close,
      volume: toNumberOrNull(row.acml_vol),
      retrievedAt,
      dataStatus: statusFor(close),
      source: "KIS Open API",
      sourceTrId: "FHKST03030100",
    };
  });
}

export function normalizeDomesticCashBalance(
  raw: z.infer<typeof DomesticBalanceRawSchema>,
  account: KisAccount,
  acntPrdtCd: string,
  retrievedAt: string,
): CashBalance {
  const summary = raw.output2[0];
  const deposit = summary ? toNumberOrNull(summary.dnca_tot_amt) : null;
  return {
    accountRefMasked: maskAccount(account),
    accountProductCode: acntPrdtCd,
    currency: "KRW",
    depositAmount: deposit,
    withdrawableAmount: deposit,
    retrievedAt,
    dataStatus: statusFor(deposit),
  };
}

export function normalizeFxRates(
  raw: z.infer<typeof PresentBalanceRawSchema>,
  retrievedAt: string,
): FxRate[] {
  return raw.output2.map((row) => {
    const rate = toNumberOrNull(row.frst_bltn_exrt);
    return {
      baseCurrency: row.crcy_cd,
      quoteCurrency: "KRW",
      rate,
      rateType: "frst_bltn_exrt",
      source: "KIS 해외주식 체결기준현재잔고(VTRP6504R)",
      retrievedAt,
      // 실시간 갱신 여부 미검증 — docs/08 §3.4에 따라 HYPOTHESIS 유지
      status: "HYPOTHESIS",
      dataStatus: statusFor(rate),
    };
  });
}

export function normalizeOverseasCashBalance(
  _raw: z.infer<typeof OverseasBalanceRawSchema>,
  account: KisAccount,
  acntPrdtCd: string,
  currency: string,
  retrievedAt: string,
): CashBalance {
  // VTTS3012R output2는 매입금액·손익 합계 필드만 제공하며(docs/06 §16 PoC 원본 응답 참조),
  // 보유 종목이 없는 계좌로만 테스트해 실제 "외화 예수금" 필드를 확인하지 못했다.
  // 잘못된 필드를 예수금으로 오표시하지 않기 위해 명시적으로 MISSING 처리한다.
  // 확정되면 이 함수를 갱신한다 (docs/09 §8 미확정 사항).
  return {
    accountRefMasked: maskAccount(account),
    accountProductCode: acntPrdtCd,
    currency,
    depositAmount: null,
    withdrawableAmount: null,
    retrievedAt,
    dataStatus: "MISSING",
  };
}

export function normalizeDomesticBuyable(
  raw: z.infer<typeof DomesticBuyableRawSchema>,
  symbol: string,
  retrievedAt: string,
) {
  const cash = toNumberOrNull(raw.output.ord_psbl_cash);
  return {
    internalMarket: "KR_EQUITY",
    symbol,
    currency: "KRW" as const,
    orderableCash: cash,
    maxOrderableQuantity: toNumberOrNull(raw.output.max_buy_qty),
    retrievedAt,
    dataStatus: statusFor(cash),
  };
}

export function normalizeOverseasBuyable(
  raw: z.infer<typeof OverseasBuyableRawSchema>,
  internalMarket: string,
  symbol: string,
  currency: string,
  retrievedAt: string,
) {
  const cash = toNumberOrNull(raw.output.ord_psbl_frcr_amt);
  return {
    internalMarket,
    symbol,
    currency,
    orderableCash: cash,
    maxOrderableQuantity: toNumberOrNull(raw.output.max_ord_psbl_qty),
    retrievedAt,
    dataStatus: statusFor(cash),
  };
}
