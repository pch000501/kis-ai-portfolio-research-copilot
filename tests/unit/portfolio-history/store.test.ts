import { beforeEach, describe, expect, it } from "vitest";
import {
  appendPortfolioValueObservation,
  getPortfolioValueHistory,
  resetPortfolioHistoryForTests,
} from "@/services/portfolio-history/store";

describe("portfolio value history store", () => {
  beforeEach(() => {
    resetPortfolioHistoryForTests();
  });

  it("append한 관측치를 조회할 수 있다", () => {
    appendPortfolioValueObservation({ observedAt: new Date().toISOString(), totalMarketValueKRW: 10_000_000 });
    expect(getPortfolioValueHistory(30)).toHaveLength(1);
  });

  it("조회창(lookbackDays)보다 오래된 관측치는 제외한다", () => {
    const old = new Date(Date.now() - 40 * 86_400_000).toISOString();
    const recent = new Date().toISOString();
    appendPortfolioValueObservation({ observedAt: old, totalMarketValueKRW: 9_000_000 });
    appendPortfolioValueObservation({ observedAt: recent, totalMarketValueKRW: 10_000_000 });

    const history = getPortfolioValueHistory(30);
    expect(history).toHaveLength(1);
    expect(history[0].totalMarketValueKRW).toBe(10_000_000);
  });

  it("resetPortfolioHistoryForTests 이후에는 비어 있다", () => {
    appendPortfolioValueObservation({ observedAt: new Date().toISOString(), totalMarketValueKRW: 10_000_000 });
    resetPortfolioHistoryForTests();
    expect(getPortfolioValueHistory(30)).toEqual([]);
  });
});
