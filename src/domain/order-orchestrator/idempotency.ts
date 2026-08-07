import type { IdempotencyKeyParts } from "@/types/order";

/** 날짜+마스킹계좌+시장+종목+방향+전략버전 (FR-08 AC, docs/07 §8). */
export function buildIdempotencyKey(parts: IdempotencyKeyParts): string {
  return [parts.tradingDate, parts.accountRefMasked, parts.internalMarket, parts.symbol, parts.side, parts.strategyVersion].join(
    ":",
  );
}

/** 동일 키의 주문이 이미 존재하는지 확인한다. UI 비활성화가 아니라 서버 측 최종 방어선(docs/07 §8). */
export function isDuplicateOrder(key: string, existingKeys: ReadonlySet<string>): boolean {
  return existingKeys.has(key);
}
