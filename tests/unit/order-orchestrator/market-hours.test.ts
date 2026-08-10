import { describe, expect, it } from "vitest";
import { determineKrxMarketStatus } from "@/domain/order-orchestrator/market-hours";

describe("determineKrxMarketStatus", () => {
  it("평일 장중(KST 11:00)이면 OPEN이다", () => {
    // 2026-08-10은 월요일. UTC 02:00 = KST 11:00.
    expect(determineKrxMarketStatus(new Date("2026-08-10T02:00:00.000Z"))).toBe("OPEN");
  });

  it("평일이라도 개장 전(KST 08:59)이면 CLOSED다", () => {
    expect(determineKrxMarketStatus(new Date("2026-08-09T23:59:00.000Z"))).toBe("CLOSED"); // 전일 UTC 23:59 = 다음날 KST 08:59
  });

  it("평일 장마감 이후(KST 15:31)면 CLOSED다", () => {
    expect(determineKrxMarketStatus(new Date("2026-08-10T06:31:00.000Z"))).toBe("CLOSED");
  });

  it("주말이면 시간과 무관하게 CLOSED다", () => {
    // 2026-08-08은 토요일, KST 11:00.
    expect(determineKrxMarketStatus(new Date("2026-08-08T02:00:00.000Z"))).toBe("CLOSED");
  });

  it("공휴일 테이블은 없다는 알려진 한계 — 평일이면 공휴일이어도 OPEN을 반환할 수 있다", () => {
    // 이 테스트는 한계 자체를 문서화한다(설날 등 특정 날짜 하드코딩 없음).
    expect(determineKrxMarketStatus(new Date("2026-08-10T02:00:00.000Z"))).toBe("OPEN");
  });
});
