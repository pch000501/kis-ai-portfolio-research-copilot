import { describe, expect, it } from "vitest";
import { calculateMaxDrawdown } from "@/domain/portfolio/calculate-max-drawdown";

describe("calculateMaxDrawdown", () => {
  it("관측치가 0개면 null(계산 불가)", () => {
    expect(calculateMaxDrawdown([])).toBeNull();
  });

  it("관측치가 1개면 null(하락을 판단할 기준점이 없음)", () => {
    expect(calculateMaxDrawdown([{ observedAt: "2026-08-01T00:00:00.000Z", totalMarketValueKRW: 10_000_000 }])).toBeNull();
  });

  it("값이 계속 상승/유지되면 낙폭은 0이다(0으로 대체한 게 아니라 실제로 하락이 없음)", () => {
    const result = calculateMaxDrawdown([
      { observedAt: "2026-08-01T00:00:00.000Z", totalMarketValueKRW: 10_000_000 },
      { observedAt: "2026-08-02T00:00:00.000Z", totalMarketValueKRW: 10_000_000 },
      { observedAt: "2026-08-03T00:00:00.000Z", totalMarketValueKRW: 10_500_000 },
    ]);
    expect(result).toBe(0);
  });

  it("고점 대비 하락폭 중 가장 큰 값을 반환한다", () => {
    const result = calculateMaxDrawdown([
      { observedAt: "2026-08-01T00:00:00.000Z", totalMarketValueKRW: 10_000_000 }, // 고점
      { observedAt: "2026-08-02T00:00:00.000Z", totalMarketValueKRW: 9_000_000 }, // -10%
      { observedAt: "2026-08-03T00:00:00.000Z", totalMarketValueKRW: 9_500_000 }, // -5% (고점 대비)
      { observedAt: "2026-08-04T00:00:00.000Z", totalMarketValueKRW: 8_500_000 }, // -15% (최대)
    ]);
    expect(result).toBeCloseTo(-15, 10);
  });

  it("입력 순서가 섞여 있어도 시간순으로 정렬해 계산한다", () => {
    const result = calculateMaxDrawdown([
      { observedAt: "2026-08-02T00:00:00.000Z", totalMarketValueKRW: 9_000_000 },
      { observedAt: "2026-08-01T00:00:00.000Z", totalMarketValueKRW: 10_000_000 },
    ]);
    expect(result).toBeCloseTo(-10, 10);
  });

  it("고점 갱신 후 재하락하면 새 고점 기준으로 낙폭을 다시 계산한다", () => {
    const result = calculateMaxDrawdown([
      { observedAt: "2026-08-01T00:00:00.000Z", totalMarketValueKRW: 10_000_000 },
      { observedAt: "2026-08-02T00:00:00.000Z", totalMarketValueKRW: 12_000_000 }, // 새 고점
      { observedAt: "2026-08-03T00:00:00.000Z", totalMarketValueKRW: 10_800_000 }, // 새 고점 대비 -10%
    ]);
    expect(result).toBeCloseTo(-10, 10);
  });
});
