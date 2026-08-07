/**
 * 주문 규모 산정 정책 (가설, docs/01 4장 "모든 리밸런싱 임계값과 주문 유형" 미확정 사항의
 * 연장선 — Rule Engine 임계값과 동일하게 HYPOTHESIS 상태로 취급한다).
 *
 * 정책: 목표 비중과 현재 비중의 차이를 한 번의 주문으로 전량 채운다.
 *   주문금액(KRW) = |목표비중 - 현재비중| × 총평가금액
 *   방향 = 목표비중 > 현재비중이면 BUY, 아니면 SELL
 *   수량 = floor(주문금액 / 원통화 환산 현재가) — 정수 주 단위, 소수 수량 없음
 *   SELL은 보유수량을 넘을 수 없다(매도 가능 수량 캡).
 *
 * 분할매수/매도, 슬리피지, 거래비용은 고려하지 않는다 — 승인 전에는 운영 확정 기준으로
 * 쓰지 않는다(PM_GUIDE 10.2와 동일한 원칙).
 */

export interface SizeOrderInput {
  /** 0~1. evaluateCandidate가 CANDIDATE를 낸 뒤에만 호출한다는 전제이므로 null을 받지 않는다. */
  currentWeight: number;
  targetWeight: number;
  totalMarketValueKRW: number;
  /** 종목 원통화 기준 현재가 (예: USD 종목이면 USD 가격). */
  priceNative: number;
  /** 원통화 → KRW 환율. KRW 종목이면 1. */
  fxRateToKrw: number;
  /** SELL일 때 매도 가능 수량 캡. BUY에서는 사용하지 않는다. */
  heldQuantity: number;
}

export interface SizedOrder {
  side: "BUY" | "SELL";
  quantity: number;
  estimatedAmountKRW: number;
  /** 주문 후 예상 비중(근사치) — 총평가금액이 주문으로 변하는 효과는 반영하지 않는다. */
  postOrderWeight: number;
}

/** 정책상 유의미한 주문이 나오지 않으면(수량 0, 가격 정보 없음 등) null을 반환한다. */
export function sizeOrder(input: SizeOrderInput): SizedOrder | null {
  const deviation = input.targetWeight - input.currentWeight;
  if (deviation === 0) return null;

  const side: SizedOrder["side"] = deviation > 0 ? "BUY" : "SELL";
  const desiredAmountKRW = Math.abs(deviation) * input.totalMarketValueKRW;

  const priceKRW = input.priceNative * input.fxRateToKrw;
  if (priceKRW <= 0) return null;

  let quantity = Math.floor(desiredAmountKRW / priceKRW);
  if (side === "SELL") {
    quantity = Math.min(quantity, input.heldQuantity);
  }
  if (quantity <= 0) return null;

  const estimatedAmountKRW = quantity * priceKRW;
  const currentValueKRW = input.currentWeight * input.totalMarketValueKRW;
  const newValueKRW = side === "BUY" ? currentValueKRW + estimatedAmountKRW : currentValueKRW - estimatedAmountKRW;
  const postOrderWeight = input.totalMarketValueKRW > 0 ? newValueKRW / input.totalMarketValueKRW : 0;

  return { side, quantity, estimatedAmountKRW, postOrderWeight };
}
