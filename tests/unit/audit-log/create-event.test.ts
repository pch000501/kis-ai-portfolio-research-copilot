import { describe, expect, it } from "vitest";
import { createAuditEvent } from "@/domain/audit-log/create-event";

const BASE = {
  eventId: "evt-1",
  correlationId: "corr-1",
  eventType: "RULE_EVAL" as const,
  actor: "SYSTEM" as const,
  occurredAt: "2026-08-07T00:00:00.000Z",
  relatedEntityType: "RuleEvaluation",
  relatedEntityId: "eval-1",
};

describe("createAuditEvent", () => {
  it("정상 summary면 이벤트를 생성한다", () => {
    const event = createAuditEvent({ ...BASE, summary: "005930 RULE-WEIGHT-DEVIATION → CANDIDATE" });
    expect(event.eventId).toBe("evt-1");
    expect(event.relatedVersions).toBeNull();
  });

  it("relatedVersions을 전달하면 그대로 포함된다", () => {
    const event = createAuditEvent({
      ...BASE,
      summary: "정상 요약",
      relatedVersions: { ruleId: "RULE-WEIGHT-DEVIATION", ruleVersion: "0.1-hypothesis" },
    });
    expect(event.relatedVersions).toEqual({ ruleId: "RULE-WEIGHT-DEVIATION", ruleVersion: "0.1-hypothesis" });
  });

  it("summary에 마스킹되지 않은 계좌번호로 의심되는 값이 있으면 예외를 던진다", () => {
    expect(() => createAuditEvent({ ...BASE, summary: "계좌번호 1234567801 사용" })).toThrow();
  });

  it("summary에 긴 토큰형 문자열이 있으면 예외를 던진다", () => {
    expect(() =>
      createAuditEvent({ ...BASE, summary: "키 aBc123XyZ890qWeRtYuIoP12 노출됨" }),
    ).toThrow();
  });
});
