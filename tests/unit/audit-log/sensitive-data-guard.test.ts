import { describe, expect, it } from "vitest";
import { detectUnmaskedSensitiveData } from "@/domain/audit-log/sensitive-data-guard";

describe("detectUnmaskedSensitiveData", () => {
  it("긴 토큰형 문자열(24자 이상 영숫자/기호 연속)을 탐지한다", () => {
    const token = "aBc123XyZ890qWeRtYuIoP12"; // 24자
    const findings = detectUnmaskedSensitiveData(`발급된 키: ${token}`);
    expect(findings.length).toBeGreaterThan(0);
  });

  it("마스킹되지 않은 계좌번호 10자리(원 뒤에 안 붙는 경우)를 탐지한다", () => {
    const findings = detectUnmaskedSensitiveData("계좌번호 1234567801 사용");
    expect(findings.some((f) => f.includes("account-id-like"))).toBe(true);
  });

  it("kebab-case 규칙 ID는 오탐하지 않는다", () => {
    const findings = detectUnmaskedSensitiveData("RULE-WEIGHT-DEVIATION → CANDIDATE");
    expect(findings).toEqual([]);
  });

  it("금액(10자리 + '원')은 계좌번호로 오탐하지 않는다", () => {
    const findings = detectUnmaskedSensitiveData("총 평가금액 1234567890원, 완전성 COMPLETE");
    expect(findings).toEqual([]);
  });

  it("일반적인 짧은 요약 문장은 아무것도 탐지하지 않는다", () => {
    const findings = detectUnmaskedSensitiveData("005930 RULE-WEIGHT-DEVIATION → CANDIDATE");
    expect(findings).toEqual([]);
  });
});
