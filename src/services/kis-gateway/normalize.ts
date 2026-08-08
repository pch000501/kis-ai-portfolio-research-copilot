import type {
  CashBalance,
  DailyBar,
  DataStatus,
  EtfNav,
  FxRate,
  MarketQuote,
  Position,
} from "@/types/kis-domain";
import type { KisAccount } from "./env";
import type {
  DomesticBalanceRawSchema,
  DomesticBuyableRawSchema,
  DomesticDailyChartRawSchema,
  DomesticPriceRawSchema,
  NavComparisonTrendRawSchema,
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

/** docs/08 §3.5. 시장가·NAV 둘 다 값이 있을 때만 괴리율을 계산하고, 그 외에는 null(0으로 대체 금지). */
export function normalizeEtfNav(
  raw: z.infer<typeof NavComparisonTrendRawSchema>,
  internalMarket: string,
  symbol: string,
  retrievedAt: string,
): EtfNav {
  const marketPrice = toNumberOrNull(raw.output1.stck_prpr);
  const nav = toNumberOrNull(raw.output2.nav);
  const premiumDiscountPct = marketPrice !== null && nav ? ((marketPrice - nav) / nav) * 100 : null;
  return {
    internalMarket,
    symbol,
    marketPrice,
    nav,
    premiumDiscountPct,
    retrievedAt,
    dataStatus: marketPrice !== null && nav !== null ? "OK" : "MISSING",
    source: "KIS Open API",
    sourceTrId: "FHPST02440000",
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

/**
 * VTTC8434R output1(보유종목). 실제 계좌가 보유 종목이 없어 이 매핑은 공식 문서 필드명
 * (pdno/hldg_qty/pchs_avg_pric/evlu_amt)만 근거로 하며, 실보유 데이터로 검증되지 않았다
 * (docs/09 §6.1 체크리스트). 값이 이상하면 이 함수부터 의심할 것.
 */
export function normalizeDomesticPositions(
  raw: z.infer<typeof DomesticBalanceRawSchema>,
  account: KisAccount,
  acntPrdtCd: string,
  retrievedAt: string,
): Position[] {
  // 종목번호(pdno)가 없는 행은 어떤 포지션인지 식별할 수 없어 빈 문자열로 채우지 않고
  // 건너뛴다 — 식별자를 지어내지 않는다는 원칙(PM_GUIDE 7.2)은 숫자뿐 아니라 여기도 적용된다.
  return raw.output1.flatMap((row) => {
    if (row.pdno === undefined) return [];
    const marketValue = row.evlu_amt !== undefined ? toNumberOrNull(row.evlu_amt) : null;
    return [
      {
        accountRefMasked: maskAccount(account),
        accountProductCode: acntPrdtCd,
        internalMarket: "KR_EQUITY",
        symbol: row.pdno,
        currency: "KRW",
        positionQuantity: row.hldg_qty !== undefined ? toNumberOrNull(row.hldg_qty) : null,
        averagePrice: row.pchs_avg_pric !== undefined ? toNumberOrNull(row.pchs_avg_pric) : null,
        nativeMarketValue: marketValue,
        retrievedAt,
        dataStatus: statusFor(marketValue),
      },
    ];
  });
}

/**
 * VTTS3012R output1(보유종목). 평가금액에 해당하는 필드를 공식 문서·PoC 어디에서도 아직
 * 확인하지 못했다(docs/09 §6.1: "실보유 케이스는 P1/운영 단계 재확인"). 수량·매입평균가는
 * 있지만 원화 계산에 필요한 nativeMarketValue는 잘못 매핑하느니 정직하게 MISSING으로 둔다
 * (normalizeOverseasCashBalance와 동일한 판단).
 */
export function normalizeOverseasPositions(
  raw: z.infer<typeof OverseasBalanceRawSchema>,
  account: KisAccount,
  acntPrdtCd: string,
  internalMarket: string,
  currency: string,
  retrievedAt: string,
): Position[] {
  return raw.output1.flatMap((row) => {
    if (row.ovrs_pdno === undefined) return [];
    return [
      {
        accountRefMasked: maskAccount(account),
        accountProductCode: acntPrdtCd,
        internalMarket,
        symbol: row.ovrs_pdno,
        currency,
        positionQuantity: row.ovrs_cblc_qty !== undefined ? toNumberOrNull(row.ovrs_cblc_qty) : null,
        averagePrice: row.pchs_avg_pric !== undefined ? toNumberOrNull(row.pchs_avg_pric) : null,
        nativeMarketValue: null,
        retrievedAt,
        dataStatus: "MISSING" as const,
      },
    ];
  });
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
