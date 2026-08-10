import { describe, expect, it } from "vitest";
import { roundToTickSize } from "@/services/kis-gateway/tick-size";

describe("roundToTickSize", () => {
  it("2026-08-10 P2 PoC에서 실제로 거부됐던 가격(230,750원)을 호가단위(500원)에 맞춰 반올림한다", () => {
    // 재시도 시점에는 새로 조회한 가격이 우연히 이미 500원 단위(230,500원)라 이 반올림
    // 분기 자체는 실거래로는 아직 검증되지 않았다 — KRX 공식 호가단위 규칙 기준 계산값이다.
    expect(roundToTickSize(230_750)).toBe(231_000);
  });

  it("이미 호가단위에 맞는 가격은 그대로 둔다 — 실제 성공한 주문(230,500원)이 이 경로", () => {
    expect(roundToTickSize(230_500)).toBe(230_500);
  });

  it("구간별 호가단위를 적용한다", () => {
    expect(roundToTickSize(1_234)).toBe(1_234); // <2,000: 1원
    expect(roundToTickSize(3_212)).toBe(3_210); // 2,000~5,000: 5원
    expect(roundToTickSize(12_345)).toBe(12_350); // 5,000~20,000: 10원
    expect(roundToTickSize(45_170)).toBe(45_150); // 20,000~50,000: 50원
    expect(roundToTickSize(98_090)).toBe(98_100); // 50,000~200,000: 100원 (KODEX 200 실측가)
    expect(roundToTickSize(600_400)).toBe(600_000); // ≥500,000: 1,000원
  });
});
