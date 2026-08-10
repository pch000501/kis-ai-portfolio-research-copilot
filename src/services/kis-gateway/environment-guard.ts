import type { KisEnv } from "./env";

/**
 * FR-10 Environment Guard.
 * 단일 설정값에 의존하지 않고 다중 방어로 실전 진입을 구조적으로 차단한다
 * (docs/07 §6.1, scripts/poc/kis_poc.py의 environment_guard()를 이식).
 */

/** 모의(vts) TR_ID로 확인된 값만 여기에 추가한다 (docs/09 참조). 실전 TR_ID는 절대 넣지 않는다. */
export const ALLOWED_VIRTUAL_TR_IDS = new Set([
  "VTTC8434R", // 국내 잔고조회
  "FHKST01010100", // 국내 현재가 (공통)
  "FHKST03010100", // 국내 일봉 (공통)
  "HHDFS00000300", // 해외 현재가 (공통)
  "FHKST03030100", // 해외 일봉 (공통)
  "VTTS3012R", // 해외 잔고조회
  "VTRP6504R", // 해외 체결기준현재잔고(환율 후보)
  "VTTC8908R", // 국내 매수가능조회
  "VTTS3007R", // 해외 매수가능금액조회
  "FHPST02440000", // ETF NAV 비교추이(종목), 국내 한정
  "VTTC0802U", // 국내 주식주문(현금) 매수 — 2026-08-10 장중 PoC로 실제 체결 확인(docs/09 3장)
  "VTTC0801U", // 국내 주식주문(현금) 매도 — 2026-08-10 장중 PoC로 실제 접수 확인(docs/09 3장)
  "VTTT1002U", // 해외(나스닥/뉴욕/아멕스) 매수 — 2026-08-10 PoC로 형식 실증(체결은 미확인, docs/09 4장)
  "VTTT1001U", // 해외(나스닥/뉴욕/아멕스) 매도 — 2026-08-10 문헌 교차검증, PoC 실행은 미국 장중 예정(docs/09 4장)
]);

export class EnvironmentGuardError extends Error {}

/** 실전 인증정보로 흔히 쓰이는 환경변수 이름 패턴. 값이 존재하면 기동 자체를 거부한다. */
const SUSPICIOUS_REAL_ENV_KEYS = ["KIS_APP_KEY", "KIS_APP_SECRET", "KIS_REAL_APP_KEY", "KIS_REAL_APP_SECRET"];

export function assertVirtualEnvironment(env: KisEnv): void {
  if (env.TRADING_ENVIRONMENT !== "virtual") {
    throw new EnvironmentGuardError(
      `TRADING_ENVIRONMENT가 virtual이 아닙니다: ${env.TRADING_ENVIRONMENT}`,
    );
  }

  if (!env.KIS_VIRTUAL_API_BASE_URL.includes("vts")) {
    throw new EnvironmentGuardError(
      `모의(vts) 도메인으로 보이지 않아 중단합니다: ${env.KIS_VIRTUAL_API_BASE_URL}`,
    );
  }

  if (env.KIS_VIRTUAL_API_BASE_URL.includes("openapi.koreainvestment.com:9443")) {
    throw new EnvironmentGuardError("실전 Domain으로 의심되는 URL이라 중단합니다.");
  }

  const leaked = SUSPICIOUS_REAL_ENV_KEYS.filter((key) => Boolean(process.env[key]));
  if (leaked.length > 0) {
    throw new EnvironmentGuardError(`실전 관련 환경변수가 감지되어 중단합니다: ${leaked.join(", ")}`);
  }
}

export function assertAllowedTrId(trId: string): void {
  if (!ALLOWED_VIRTUAL_TR_IDS.has(trId)) {
    throw new EnvironmentGuardError(`허용되지 않은 TR_ID입니다(모의 allowlist 밖): ${trId}`);
  }
}
