/**
 * KRX 국내주식 호가단위(2023-01 개정 기준) 반올림.
 * 2026-08-10 P2 PoC에서 지정가 주문이 `msg_cd=40030000 "호가단위 오류"`로 거부된 뒤 추가함
 * (scripts/poc/kis_poc_p2_order.py의 round_to_tick_size()와 동일 테이블).
 */
const TICK_TIERS: readonly [upperBoundExclusive: number, tick: number][] = [
  [2_000, 1],
  [5_000, 5],
  [20_000, 10],
  [50_000, 50],
  [200_000, 100],
  [500_000, 500],
  [Infinity, 1000],
];

export function roundToTickSize(price: number): number {
  for (const [upperBoundExclusive, tick] of TICK_TIERS) {
    if (price < upperBoundExclusive) {
      return Math.round(price / tick) * tick;
    }
  }
  return price;
}
