import { describe, expect, it } from "vitest";
import { buildIdempotencyKey, isDuplicateOrder } from "@/domain/order-orchestrator/idempotency";

describe("buildIdempotencyKey", () => {
  it("날짜+마스킹계좌+시장+종목+방향+전략버전을 결합한다", () => {
    const key = buildIdempotencyKey({
      tradingDate: "2026-08-07",
      accountRefMasked: "****0000",
      internalMarket: "KR_EQUITY",
      symbol: "005930",
      side: "BUY",
      strategyVersion: "RULE-WEIGHT-DEVIATION@0.1-hypothesis",
    });

    expect(key).toBe("2026-08-07:****0000:KR_EQUITY:005930:BUY:RULE-WEIGHT-DEVIATION@0.1-hypothesis");
  });

  it("구성요소가 하나라도 다르면 다른 키가 생성된다", () => {
    const base = {
      tradingDate: "2026-08-07",
      accountRefMasked: "****0000",
      internalMarket: "KR_EQUITY",
      symbol: "005930",
      side: "BUY" as const,
      strategyVersion: "v1",
    };
    const keyA = buildIdempotencyKey(base);
    const keyB = buildIdempotencyKey({ ...base, side: "SELL" });
    expect(keyA).not.toBe(keyB);
  });
});

describe("isDuplicateOrder", () => {
  it("이미 존재하는 키면 true", () => {
    expect(isDuplicateOrder("k1", new Set(["k1", "k2"]))).toBe(true);
  });

  it("존재하지 않는 키면 false", () => {
    expect(isDuplicateOrder("k3", new Set(["k1", "k2"]))).toBe(false);
  });
});
