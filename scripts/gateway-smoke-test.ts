/**
 * KIS Adapter Gateway(src/services/kis-gateway) 스모크 테스트.
 * 실제 프로덕션 Gateway 코드를 그대로 임포트해 모의 API로 호출한다 — Python PoC
 * (scripts/poc/kis_poc.py)와 동일한 방식으로 "이식이 실제로 동작하는지" 검증한다.
 *
 * 실행: npx tsx scripts/gateway-smoke-test.ts
 * 주의: .env의 모의 자격증명을 사용해 실제 네트워크 호출을 수행한다. 조회만 수행하며
 *      주문 관련 함수는 Gateway에 애초에 존재하지 않는다.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { calculatePortfolioSnapshot } from "../src/domain/portfolio/calculate-snapshot";
import { KisGateway } from "../src/services/kis-gateway";

/** tsx는 Next.js처럼 .env를 자동 로드하지 않으므로 최소 로더를 직접 둔다(새 의존성 추가 없이). */
function loadDotEnv(path: string): void {
  const content = readFileSync(path, "utf-8");
  for (const line of content.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#") || !trimmed.includes("=")) continue;
    const [key, ...rest] = trimmed.split("=");
    if (process.env[key] === undefined) {
      process.env[key] = rest.join("=");
    }
  }
}

async function main() {
  loadDotEnv(resolve(__dirname, "../.env"));

  const domesticCash = await KisGateway.getDomesticCashBalance();
  console.log("[국내 잔고]", domesticCash);
  console.log("[국내 현재가]", await KisGateway.getDomesticPrice("005930"));
  console.log("[국내 매수가능]", await KisGateway.getDomesticBuyable("005930"));
  const domesticBars = await KisGateway.getDomesticDailyBars("005930");
  console.log("[국내 일봉] 건수:", domesticBars.length, "최신:", domesticBars[0]);
  console.log("[해외 현재가]", await KisGateway.getOverseasPrice("US_NASDAQ", "AAPL"));
  const overseasBars = await KisGateway.getOverseasDailyBars("US_NASDAQ", "AAPL");
  console.log("[해외 일봉] 건수:", overseasBars.length, "최신:", overseasBars[0]);
  const overseasCash = await KisGateway.getOverseasCashBalance("US_NASDAQ");
  console.log("[해외 잔고]", overseasCash);
  const fxRates = await KisGateway.getFxRates();
  console.log("[환율 후보]", fxRates);

  // 실제 계좌는 보유 종목이 없어 positions는 빈 배열로 전달한다(계좌 상태 그대로 반영).
  const snapshot = calculatePortfolioSnapshot({
    domesticPositions: [],
    overseasPositions: [],
    cashBalances: [domesticCash, overseasCash],
    fxRates,
  });
  console.log("[포트폴리오 스냅샷]", snapshot);

  await KisGateway.shutdown();
  console.log("[완료] 토큰 폐기됨");
}

main().catch((err) => {
  console.error("[실패]", err instanceof Error ? err.message : err);
  process.exitCode = 1;
});
