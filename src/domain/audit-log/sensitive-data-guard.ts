/**
 * 로그에 인증정보나 전체 계좌번호가 남지 않도록 하는 2차 방어선(FR-09 AC).
 * 1차 방어는 애초에 accountRefMasked처럼 마스킹된 값만 필드에 담는 것이고(코드 전반의
 * 관례), 이 함수는 summary 문자열에 원문이 실수로 섞여 들어간 경우를 잡아낸다.
 *
 * 완전한 비밀정보 탐지기가 아니라 이 프로젝트의 실제 위험 패턴 2가지에 한정한 최선의
 * 휴리스틱이다: (1) KIS App Key/Secret 같은 긴 토큰형 문자열, (2) 마스킹되지 않은
 * 계좌번호 10자리(env.ts KIS_VIRTUAL_ACCOUNT_ID와 동일 포맷: 계좌 8 + 상품코드 2).
 */

/** 하이픈·언더스코어는 제외한다 — "RULE-WEIGHT-DEVIATION" 같은 kebab-case 식별자가
 *  오탐되는 것을 막기 위함이다. KIS App Key/Secret은 실제로 하이픈을 쓰지 않는다. */
const LONG_TOKEN_PATTERN = /[A-Za-z0-9+/=]{24,}/g;

/** "원"으로 바로 끝나는 10자리는 금액(KRW)일 가능성이 높아 제외한다. */
const RAW_ACCOUNT_ID_PATTERN = /\b\d{10}\b(?!원)/g;

export function detectUnmaskedSensitiveData(text: string): readonly string[] {
  const findings = new Set<string>();

  for (const match of text.matchAll(LONG_TOKEN_PATTERN)) {
    findings.add(`token-like:${match[0].slice(0, 6)}…(${match[0].length}자)`);
  }
  for (const match of text.matchAll(RAW_ACCOUNT_ID_PATTERN)) {
    findings.add(`account-id-like:${match[0]}`);
  }

  return [...findings];
}
