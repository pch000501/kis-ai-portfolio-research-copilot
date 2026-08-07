import { describe, expect, it } from "vitest";
import { sizeOrder } from "@/domain/order-orchestrator/size-order";

describe("sizeOrder", () => {
  it("현재 비중이 목표보다 낮으면 BUY, 부족분만큼 원화 금액을 산정한다", () => {
    const result = sizeOrder({
      currentWeight: 0.2,
      targetWeight: 0.3,
      totalMarketValueKRW: 10_000_000,
      priceNative: 70_000,
      fxRateToKrw: 1,
      heldQuantity: 0,
    });

    expect(result?.side).toBe("BUY");
    // 부족분 10% * 10,000,000 = 1,000,000원 → 70,000원 단가로 14주(980,000원)
    expect(result?.quantity).toBe(14);
    expect(result?.estimatedAmountKRW).toBe(980_000);
  });

  it("현재 비중이 목표보다 높으면 SELL이고 보유수량을 넘지 않는다", () => {
    const result = sizeOrder({
      currentWeight: 0.5,
      targetWeight: 0.3,
      totalMarketValueKRW: 10_000_000,
      priceNative: 70_000,
      fxRateToKrw: 1,
      heldQuantity: 5, // 산정 수량보다 적게 보유 → 캡 적용
    });

    expect(result?.side).toBe("SELL");
    expect(result?.quantity).toBe(5);
  });

  it("해외 종목은 원통화 가격에 환율을 곱해 원화 환산한다", () => {
    const result = sizeOrder({
      currentWeight: 0,
      targetWeight: 0.1,
      totalMarketValueKRW: 10_000_000,
      priceNative: 100, // USD
      fxRateToKrw: 1400,
      heldQuantity: 0,
    });

    // 목표 10% = 1,000,000원, 단가 100*1400=140,000원 → 7주
    expect(result?.quantity).toBe(7);
    expect(result?.side).toBe("BUY");
  });

  it("비중 차이가 0이면 null(주문 불필요)", () => {
    const result = sizeOrder({
      currentWeight: 0.3,
      targetWeight: 0.3,
      totalMarketValueKRW: 10_000_000,
      priceNative: 70_000,
      fxRateToKrw: 1,
      heldQuantity: 0,
    });
    expect(result).toBeNull();
  });

  it("가격이 0 이하이면 null(0으로 나누지 않음)", () => {
    const result = sizeOrder({
      currentWeight: 0.2,
      targetWeight: 0.3,
      totalMarketValueKRW: 10_000_000,
      priceNative: 0,
      fxRateToKrw: 1,
      heldQuantity: 0,
    });
    expect(result).toBeNull();
  });

  it("산정된 수량이 0주면 null(예: 편차가 아주 작음)", () => {
    const result = sizeOrder({
      currentWeight: 0.2999,
      targetWeight: 0.3,
      totalMarketValueKRW: 10_000_000,
      priceNative: 70_000,
      fxRateToKrw: 1,
      heldQuantity: 0,
    });
    expect(result).toBeNull();
  });

  it("postOrderWeight는 주문 반영 후 근사 비중을 계산한다", () => {
    const result = sizeOrder({
      currentWeight: 0.2,
      targetWeight: 0.3,
      totalMarketValueKRW: 10_000_000,
      priceNative: 70_000,
      fxRateToKrw: 1,
      heldQuantity: 0,
    });

    // 기존 2,000,000 + 980,000 = 2,980,000 / 10,000,000 = 0.298
    expect(result?.postOrderWeight).toBeCloseTo(0.298, 10);
  });
});
