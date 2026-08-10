/**
 * KIS Adapter Gateway 공개 API (docs/07 §3, §6).
 * 이 모듈이 KIS Open API와 통신하는 유일한 경로다 — AI/Rule Engine/Orchestrator는
 * 이 함수들의 반환값(Domain 타입)만 받고 원본 응답을 직접 보지 않는다.
 */
import { callKis, callKisOrder, KisApiError } from "./client";
import { loadKisEnv, splitAccount } from "./env";
import { getMarketMapping } from "./market-mapping";
import { roundToTickSize } from "./tick-size";
import {
  normalizeDomesticBuyable,
  normalizeDomesticCashBalance,
  normalizeDomesticDailyBars,
  normalizeDomesticPositions,
  normalizeDomesticPrice,
  normalizeEtfNav,
  normalizeFxRates,
  normalizeOverseasBuyable,
  normalizeOverseasCashBalance,
  normalizeOverseasDailyBars,
  normalizeOverseasPositions,
  normalizeOverseasPrice,
} from "./normalize";
import {
  DomesticBalanceRawSchema,
  DomesticBuyableRawSchema,
  DomesticDailyChartRawSchema,
  DomesticOrderCashRawSchema,
  DomesticPriceRawSchema,
  NavComparisonTrendRawSchema,
  OverseasBalanceRawSchema,
  OverseasBuyableRawSchema,
  OverseasDailyChartRawSchema,
  OverseasOrderRawSchema,
  OverseasPriceRawSchema,
  PresentBalanceRawSchema,
} from "./schemas";
import { revokeAccessToken } from "./token-manager";

export { KisApiError };
export type { KisEnv } from "./env";

function nowIso(): string {
  return new Date().toISOString();
}

export const KisGateway = {
  async getDomesticPrice(symbol: string) {
    const raw = await callKis(
      "FHKST01010100",
      "/uapi/domestic-stock/v1/quotations/inquire-price",
      { FID_COND_MRKT_DIV_CODE: "J", FID_INPUT_ISCD: symbol },
      DomesticPriceRawSchema,
    );
    return normalizeDomesticPrice(raw, "KR_EQUITY", symbol, nowIso());
  },

  async getDomesticDailyBars(symbol: string, lookbackDays = 30) {
    const today = new Date();
    const start = new Date(today.getTime() - lookbackDays * 86_400_000);
    const fmt = (d: Date) => d.toISOString().slice(0, 10).replace(/-/g, "");
    const raw = await callKis(
      "FHKST03010100",
      "/uapi/domestic-stock/v1/quotations/inquire-daily-itemchartprice",
      {
        FID_COND_MRKT_DIV_CODE: "J",
        FID_INPUT_ISCD: symbol,
        FID_INPUT_DATE_1: fmt(start),
        FID_INPUT_DATE_2: fmt(today),
        FID_PERIOD_DIV_CODE: "D",
        FID_ORG_ADJ_PRC: "1",
      },
      DomesticDailyChartRawSchema,
    );
    return normalizeDomesticDailyBars(raw, "KR_EQUITY", symbol, nowIso());
  },

  async getDomesticCashBalance() {
    const env = loadKisEnv();
    const account = splitAccount(env.KIS_VIRTUAL_ACCOUNT_ID);
    const raw = await callKis(
      "VTTC8434R",
      "/uapi/domestic-stock/v1/trading/inquire-balance",
      {
        CANO: account.cano,
        ACNT_PRDT_CD: account.acntPrdtCd,
        AFHR_FLPR_YN: "N",
        OFL_YN: "",
        INQR_DVSN: "02",
        UNPR_DVSN: "01",
        FUND_STTL_ICLD_YN: "N",
        FNCG_AMT_AUTO_RDPT_YN: "N",
        PRCS_DVSN: "01",
        CTX_AREA_FK100: "",
        CTX_AREA_NK100: "",
      },
      DomesticBalanceRawSchema,
    );
    return normalizeDomesticCashBalance(raw, account, account.acntPrdtCd, nowIso());
  },

  /** 잔고조회(VTTC8434R)의 output1(보유종목)만 필요할 때. 실보유 데이터로 검증되지 않은 매핑이다(normalize.ts 참고). */
  async getDomesticPositions() {
    const env = loadKisEnv();
    const account = splitAccount(env.KIS_VIRTUAL_ACCOUNT_ID);
    const raw = await callKis(
      "VTTC8434R",
      "/uapi/domestic-stock/v1/trading/inquire-balance",
      {
        CANO: account.cano,
        ACNT_PRDT_CD: account.acntPrdtCd,
        AFHR_FLPR_YN: "N",
        OFL_YN: "",
        INQR_DVSN: "02",
        UNPR_DVSN: "01",
        FUND_STTL_ICLD_YN: "N",
        FNCG_AMT_AUTO_RDPT_YN: "N",
        PRCS_DVSN: "01",
        CTX_AREA_FK100: "",
        CTX_AREA_NK100: "",
      },
      DomesticBalanceRawSchema,
    );
    return normalizeDomesticPositions(raw, account, account.acntPrdtCd, nowIso());
  },

  /** ETF 시장가-NAV 비교(docs/08 §3.5). 국내 ETF만 지원(FID_COND_MRKT_DIV_CODE=J 한정, docs/09). */
  async getEtfNav(symbol: string) {
    const raw = await callKis(
      "FHPST02440000",
      "/uapi/etfetn/v1/quotations/nav-comparison-trend",
      { FID_COND_MRKT_DIV_CODE: "J", FID_INPUT_ISCD: symbol },
      NavComparisonTrendRawSchema,
    );
    return normalizeEtfNav(raw, "KR_EQUITY", symbol, nowIso());
  },

  /**
   * 국내주식 현금 매수/매도 주문 제출(P2, 2026-08-10 사용자 승인 하에 장중 실제 접수·체결
   * 확인 — 매수 `ODNO=0000024057`, 매도 `ODNO=0000025892`). TR_ID는 side로 결정한다
   * (`VTTC0802U` 매수 / `VTTC0801U` 매도, 공식 저장소 constants.py 기준).
   * limitPriceKrw는 KRX 호가단위에 맞춰 자동 반올림한다 — 미준수 시 API가
   * msg_cd=40030000("호가단위 오류")로 거부함을 PoC로 확인(scripts/poc/kis_poc_p2_order.py).
   * rt_cd≠0(명확한 거부)은 KisApiError(rtCd 포함)로, 그 외 실패(HTTP 오류·해시키 실패·네트워크
   * 예외)는 rtCd 없는 오류로 던진다 — 호출자가 이 차이로 FAILED/UNCERTAIN을 구분한다.
   *
   * 매도 관찰(2026-08-10 PoC): 접수 직후 잔고조회에서 `hldg_qty`는 바로 줄지 않고
   * `ord_psbl_qty`(추가 매도가능수량)만 먼저 반영됐다 — 체결과 잔고 갱신 시점이 다를 수
   * 있다는 뜻이라, 이 값만으로 "이미 매도됐다"고 단정하면 안 된다(알려진 gap).
   */
  async submitDomesticOrder(side: "BUY" | "SELL", symbol: string, quantity: number, limitPriceKrw: number) {
    const env = loadKisEnv();
    const account = splitAccount(env.KIS_VIRTUAL_ACCOUNT_ID);
    const roundedPrice = roundToTickSize(limitPriceKrw);
    const trId = side === "BUY" ? "VTTC0802U" : "VTTC0801U";
    const raw = await callKisOrder(
      trId,
      "/uapi/domestic-stock/v1/trading/order-cash",
      {
        CANO: account.cano,
        ACNT_PRDT_CD: account.acntPrdtCd,
        PDNO: symbol,
        ORD_DVSN: "00",
        ORD_QTY: String(quantity),
        ORD_UNPR: String(roundedPrice),
      },
      DomesticOrderCashRawSchema,
    );
    return {
      brokerOrderId: raw.output?.ODNO ?? null,
      submittedPriceKrw: roundedPrice,
      submittedAt: nowIso(),
    };
  },

  /**
   * 해외(나스닥/뉴욕/아멕스) 매수·매도 주문 제출.
   *
   * 매도 TR_ID(`VTTT1001U`)는 공식 저장소 내 한 파일(`examples_llm/overseas_stock/order/order.py`)의
   * 기계적 치환 로직과는 다르지만(그 로직대로면 `VTTT1006U`), 독립된 세 출처 —
   * ① 같은 파일의 `ord_dvsn` docstring, ② `legacy/Sample01/kis_ovrseastk.py`,
   * ③ KIS 공식 모의계좌 Postman 컬렉션(`legacy/postman/모의계좌_POSTMAN_샘플코드_v1.6.json`,
   * "VTTT1001U : 미국 매도 주문") — 이 전부 `VTTT1001U`로 일치해 이 값을 채택한다
   * (2026-08-10). 매수는 이런 불일치가 없다(`TTTT1002U` → `VTTT1002U`, 기계적 치환과 일치).
   *
   * 2026-08-10 매수 PoC: `rt_cd=1, msg_cd=40100000 "모의투자 영업일이 아닙니다"`로 거부됨 —
   * TR_ID·파라미터 형식은 정상 접수됐다는 뜻(형식 오류가 아닌 영업일 판정)이나, 매수·매도
   * 둘 다 실제 체결은 미국 시장 운영시간에 재실행해야 확인 가능하다(매도는 아직 PoC 자체도
   * 미실행 — 이 함수는 형식만 문헌 교차검증됐고 실행 실증 전이다).
   */
  async submitOverseasOrder(
    side: "BUY" | "SELL",
    internalMarket: string,
    symbol: string,
    quantity: number,
    limitPriceUsd: number,
  ) {
    const mapping = getMarketMapping(internalMarket);
    const env = loadKisEnv();
    const account = splitAccount(env.KIS_VIRTUAL_ACCOUNT_ID);
    const trId = side === "BUY" ? "VTTT1002U" : "VTTT1001U";
    const raw = await callKisOrder(
      trId,
      "/uapi/overseas-stock/v1/trading/order",
      {
        CANO: account.cano,
        ACNT_PRDT_CD: account.acntPrdtCd,
        OVRS_EXCG_CD: mapping.tradingExchangeCode,
        PDNO: symbol,
        ORD_QTY: String(quantity),
        OVRS_ORD_UNPR: limitPriceUsd.toFixed(2),
        CTAC_TLNO: "",
        MGCO_APTM_ODNO: "",
        SLL_TYPE: side === "BUY" ? "" : "00", // 공식 샘플: 매수는 빈 문자열, 매도는 "00"
        ORD_SVR_DVSN_CD: "0",
        ORD_DVSN: "00", // 모의투자는 지정가만 허용(공식 문서)
      },
      OverseasOrderRawSchema,
    );
    return {
      brokerOrderId: raw.output?.ODNO ?? null,
      submittedPriceUsd: limitPriceUsd,
      submittedAt: nowIso(),
    };
  },

  async getDomesticBuyable(symbol: string) {
    const env = loadKisEnv();
    const account = splitAccount(env.KIS_VIRTUAL_ACCOUNT_ID);
    const raw = await callKis(
      "VTTC8908R",
      "/uapi/domestic-stock/v1/trading/inquire-psbl-order",
      {
        CANO: account.cano,
        ACNT_PRDT_CD: account.acntPrdtCd,
        PDNO: symbol,
        ORD_UNPR: "0",
        ORD_DVSN: "01",
        CMA_EVLU_AMT_ICLD_YN: "N",
        OVRS_ICLD_YN: "N",
      },
      DomesticBuyableRawSchema,
    );
    return normalizeDomesticBuyable(raw, symbol, nowIso());
  },

  async getOverseasPrice(internalMarket: string, symbol: string) {
    const mapping = getMarketMapping(internalMarket);
    const raw = await callKis(
      "HHDFS00000300",
      "/uapi/overseas-price/v1/quotations/price",
      { AUTH: "", EXCD: mapping.quoteExchangeCode, SYMB: symbol },
      OverseasPriceRawSchema,
    );
    return normalizeOverseasPrice(raw, internalMarket, symbol, mapping.currency, nowIso());
  },

  async getOverseasDailyBars(internalMarket: string, symbol: string, lookbackDays = 30) {
    const today = new Date();
    const start = new Date(today.getTime() - lookbackDays * 86_400_000);
    const fmt = (d: Date) => d.toISOString().slice(0, 10).replace(/-/g, "");
    const raw = await callKis(
      "FHKST03030100",
      "/uapi/overseas-price/v1/quotations/inquire-daily-chartprice",
      {
        FID_COND_MRKT_DIV_CODE: "N",
        FID_INPUT_ISCD: symbol, // 순수 티커. rsym(D+거래소+종목) 형식이 아님 — docs/09 §4 실증 참고
        FID_INPUT_DATE_1: fmt(start),
        FID_INPUT_DATE_2: fmt(today),
        FID_PERIOD_DIV_CODE: "D",
      },
      OverseasDailyChartRawSchema,
    );
    return normalizeOverseasDailyBars(raw, internalMarket, symbol, nowIso());
  },

  async getOverseasBuyable(internalMarket: string, symbol: string, orderUnitPrice: string) {
    const mapping = getMarketMapping(internalMarket);
    const env = loadKisEnv();
    const account = splitAccount(env.KIS_VIRTUAL_ACCOUNT_ID);
    const raw = await callKis(
      "VTTS3007R",
      "/uapi/overseas-stock/v1/trading/inquire-psamount",
      {
        CANO: account.cano,
        ACNT_PRDT_CD: account.acntPrdtCd,
        OVRS_EXCG_CD: mapping.tradingExchangeCode,
        OVRS_ORD_UNPR: orderUnitPrice,
        ITEM_CD: symbol,
      },
      OverseasBuyableRawSchema,
    );
    return normalizeOverseasBuyable(raw, internalMarket, symbol, mapping.currency, nowIso());
  },

  async getOverseasCashBalance(internalMarket: string) {
    const mapping = getMarketMapping(internalMarket);
    const env = loadKisEnv();
    const account = splitAccount(env.KIS_VIRTUAL_ACCOUNT_ID);
    const raw = await callKis(
      "VTTS3012R",
      "/uapi/overseas-stock/v1/trading/inquire-balance",
      {
        CANO: account.cano,
        ACNT_PRDT_CD: account.acntPrdtCd,
        OVRS_EXCG_CD: mapping.tradingExchangeCode,
        TR_CRCY_CD: mapping.currency,
        CTX_AREA_FK200: "",
        CTX_AREA_NK200: "",
      },
      OverseasBalanceRawSchema,
    );
    return normalizeOverseasCashBalance(raw, account, account.acntPrdtCd, mapping.currency, nowIso());
  },

  /** 잔고조회(VTTS3012R)의 output1(보유종목)만 필요할 때. nativeMarketValue는 항상 MISSING(normalize.ts 참고). */
  async getOverseasPositions(internalMarket: string) {
    const mapping = getMarketMapping(internalMarket);
    const env = loadKisEnv();
    const account = splitAccount(env.KIS_VIRTUAL_ACCOUNT_ID);
    const raw = await callKis(
      "VTTS3012R",
      "/uapi/overseas-stock/v1/trading/inquire-balance",
      {
        CANO: account.cano,
        ACNT_PRDT_CD: account.acntPrdtCd,
        OVRS_EXCG_CD: mapping.tradingExchangeCode,
        TR_CRCY_CD: mapping.currency,
        CTX_AREA_FK200: "",
        CTX_AREA_NK200: "",
      },
      OverseasBalanceRawSchema,
    );
    return normalizeOverseasPositions(raw, account, account.acntPrdtCd, internalMarket, mapping.currency, nowIso());
  },

  /** 환율 후보 조회. docs/08 §3.4에 따라 status는 항상 HYPOTHESIS로 반환된다. */
  async getFxRates() {
    const env = loadKisEnv();
    const account = splitAccount(env.KIS_VIRTUAL_ACCOUNT_ID);
    const raw = await callKis(
      "VTRP6504R",
      "/uapi/overseas-stock/v1/trading/inquire-present-balance",
      {
        CANO: account.cano,
        ACNT_PRDT_CD: account.acntPrdtCd,
        WCRC_FRCR_DVSN_CD: "02",
        NATN_CD: "000",
        TR_MKET_CD: "00",
        INQR_DVSN_CD: "00",
      },
      PresentBalanceRawSchema,
    );
    return normalizeFxRates(raw, nowIso());
  },

  /** PoC 세션 종료 시 토큰을 폐기한다. 장시간 실행되는 서버 프로세스에서는 호출하지 않아도 된다. */
  async shutdown() {
    const env = loadKisEnv();
    await revokeAccessToken(env);
  },
};
