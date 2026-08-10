import { z } from "zod";

/**
 * KIS 원본 응답 zod 스키마. 필드명은 PoC 실제 호출 결과(docs/06 16~18장)를 그대로 옮긴 것이며,
 * 보유 종목(output1)이 없는 계좌로만 테스트했기 때문에 종목 배열 항목 필드는 공식 문서 기준
 * 추정치다(주석 표시). 검증 실패는 예외로 던지지 않고 상위에서 dataStatus=INVALID로 흡수한다.
 */

export const KisEnvelopeSchema = z.object({
  rt_cd: z.string(),
  msg_cd: z.string().optional(),
  msg1: z.string().optional(),
});

// --- 국내 잔고조회 (VTTC8434R) ---
// output1(보유종목) 필드는 미확인 종목 배열이라 공식 문서 기준 추정 필드만 느슨하게 파싱한다.
const DomesticPositionRawSchema = z
  .object({
    pdno: z.string().optional(),
    hldg_qty: z.string().optional(),
    pchs_avg_pric: z.string().optional(),
    evlu_amt: z.string().optional(),
  })
  .loose();

const DomesticCashSummaryRawSchema = z.object({
  dnca_tot_amt: z.string(), // 예수금총금액
  tot_evlu_amt: z.string(), // 총평가금액
});

export const DomesticBalanceRawSchema = KisEnvelopeSchema.extend({
  output1: z.array(DomesticPositionRawSchema),
  output2: z.array(DomesticCashSummaryRawSchema),
});

// --- 국내 현재가 (FHKST01010100) ---
export const DomesticPriceRawSchema = KisEnvelopeSchema.extend({
  output: z.object({
    stck_prpr: z.string(), // 현재가
    prdy_vrss: z.string().optional(),
    prdy_ctrt: z.string().optional(),
    acml_vol: z.string().optional(),
  }),
});

// --- 국내 주식주문(현금) 매수 (VTTC0802U) --- 필드명이 대문자인 것은 KIS 응답 원본 그대로다.
export const DomesticOrderCashRawSchema = KisEnvelopeSchema.extend({
  output: z
    .object({
      KRX_FWDG_ORD_ORGNO: z.string().optional(),
      ODNO: z.string().optional(), // 주문번호
      ORD_TMD: z.string().optional(), // 주문시각
    })
    .optional(),
});

// --- 해외주식 주문 (나스닥/뉴욕/아멕스 매수, VTTT1002U) --- 응답 필드는 국내 주문과 동일
// (KRX_FWDG_ORD_ORGNO/ODNO/ORD_TMD, 공식 샘플 chk_order.py COLUMN_MAPPING으로 확인).
// 2026-08-10 PoC는 "모의투자 영업일이 아닙니다"(msg_cd=40100000)로 거부돼 형식만 실증됐고
// 실제 output 스키마는 아직 라이브로 검증되지 않았다 — 공식 문서 기준 정의.
export const OverseasOrderRawSchema = DomesticOrderCashRawSchema;

// --- ETF NAV 비교추이(종목) (FHPST02440000) ---
export const NavComparisonTrendRawSchema = KisEnvelopeSchema.extend({
  output1: z.object({
    stck_prpr: z.string(), // 시장가
  }),
  output2: z.object({
    nav: z.string().optional(), // NAV
  }),
});

// --- 국내 일봉 (FHKST03010100) ---
const DomesticDailyBarRowSchema = z.object({
  stck_bsop_date: z.string(),
  stck_clpr: z.string(),
  stck_oprc: z.string(),
  stck_hgpr: z.string(),
  stck_lwpr: z.string(),
  acml_vol: z.string().optional(),
});

export const DomesticDailyChartRawSchema = KisEnvelopeSchema.extend({
  output2: z.array(DomesticDailyBarRowSchema),
});

// --- 국내 매수가능조회 (VTTC8908R) ---
export const DomesticBuyableRawSchema = KisEnvelopeSchema.extend({
  output: z.object({
    ord_psbl_cash: z.string(),
    max_buy_qty: z.string().optional(),
  }),
});

// --- 해외 현재가 (HHDFS00000300) ---
export const OverseasPriceRawSchema = KisEnvelopeSchema.extend({
  output: z.object({
    last: z.string(), // 현재가
    diff: z.string().optional(),
    rate: z.string().optional(),
    tvol: z.string().optional(),
  }),
});

// --- 해외 일봉 (FHKST03030100) ---
const OverseasDailyBarRowSchema = z.object({
  stck_bsop_date: z.string(),
  ovrs_nmix_prpr: z.string(),
  ovrs_nmix_oprc: z.string(),
  ovrs_nmix_hgpr: z.string(),
  ovrs_nmix_lwpr: z.string(),
  acml_vol: z.string().optional(),
});

export const OverseasDailyChartRawSchema = KisEnvelopeSchema.extend({
  output2: z.array(OverseasDailyBarRowSchema),
});

// --- 해외 잔고조회 (VTTS3012R) ---
// output1(보유종목) 필드는 미확인 종목 배열이라 느슨하게 파싱한다.
const OverseasPositionRawSchema = z
  .object({
    ovrs_pdno: z.string().optional(),
    ovrs_cblc_qty: z.string().optional(),
    pchs_avg_pric: z.string().optional(),
  })
  .loose();

export const OverseasBalanceRawSchema = KisEnvelopeSchema.extend({
  output1: z.array(OverseasPositionRawSchema),
  output2: z
    .object({
      frcr_buy_amt_smtl1: z.string().optional(),
      tot_evlu_pfls_amt: z.string().optional(),
    })
    .loose(),
});

// --- 해외 매수가능금액조회 (VTTS3007R) ---
export const OverseasBuyableRawSchema = KisEnvelopeSchema.extend({
  output: z.object({
    ord_psbl_frcr_amt: z.string(),
    max_ord_psbl_qty: z.string().optional(),
    exrt: z.string().optional(), // 환율 (docs/08 §3.4 교차검증 출처)
  }),
});

// --- 해외 체결기준현재잔고 / 환율 후보 (VTRP6504R) ---
const FxRateRowRawSchema = z.object({
  crcy_cd: z.string(),
  crcy_cd_name: z.string().optional(),
  frst_bltn_exrt: z.string(), // 최초고시환율 (HYPOTHESIS, docs/08 §3.4)
});

export const PresentBalanceRawSchema = KisEnvelopeSchema.extend({
  output2: z.array(FxRateRowRawSchema),
});
