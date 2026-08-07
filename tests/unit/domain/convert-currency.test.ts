import { describe, expect, it } from "vitest";
import { convertToKrw } from "@/domain/portfolio/convert-currency";
import type { FxRate } from "@/types/kis-domain";

const usdRate: FxRate = {
  baseCurrency: "USD",
  quoteCurrency: "KRW",
  rate: 1400,
  rateType: "frst_bltn_exrt",
  source: "test",
  retrievedAt: "2026-08-08T00:00:00.000Z",
  status: "HYPOTHESIS",
  dataStatus: "OK",
};

describe("convertToKrw", () => {
  it("KRW는 그대로 통과시킨다", () => {
    const result = convertToKrw(10_000, "KRW", []);
    expect(result).toEqual({ valueKRW: 10_000, status: "OK" });
  });

  it("null 금액은 0으로 대체하지 않고 MISSING을 반환한다", () => {
    const result = convertToKrw(null, "USD", [usdRate]);
    expect(result.valueKRW).toBeNull();
    expect(result.status).toBe("MISSING");
  });

  it("환율이 있으면 정상 환산한다", () => {
    const result = convertToKrw(100, "USD", [usdRate]);
    expect(result).toEqual({ valueKRW: 140_000, status: "OK" });
  });

  it("해당 통화의 환율이 없으면 MISSING이고 0으로 대체하지 않는다", () => {
    const result = convertToKrw(100, "JPY", [usdRate]);
    expect(result.valueKRW).toBeNull();
    expect(result.status).toBe("MISSING");
  });

  it("환율 자체가 dataStatus=OK가 아니면 신뢰하지 않는다", () => {
    const invalidRate: FxRate = { ...usdRate, dataStatus: "INVALID" };
    const result = convertToKrw(100, "USD", [invalidRate]);
    expect(result.valueKRW).toBeNull();
    expect(result.status).toBe("MISSING");
  });
});
