import { describe, expect, it } from "vitest";
import { reconstructFlow } from "@/domain/audit-log/reconstruct";
import type { AuditEvent } from "@/types/audit";

function event(overrides: Partial<AuditEvent>): AuditEvent {
  return {
    eventId: "evt",
    correlationId: "corr-1",
    eventType: "QUERY",
    actor: "SYSTEM",
    occurredAt: "2026-08-07T00:00:00.000Z",
    relatedEntityType: "MarketData",
    relatedEntityId: "005930",
    relatedVersions: null,
    summary: "test",
    ...overrides,
  };
}

describe("reconstructFlow", () => {
  it("같은 correlationId 이벤트만 시간순으로 정렬해 반환한다", () => {
    const events = [
      event({ eventId: "e3", occurredAt: "2026-08-07T00:03:00.000Z" }),
      event({ eventId: "e1", occurredAt: "2026-08-07T00:01:00.000Z" }),
      event({ eventId: "other-corr", correlationId: "corr-2", occurredAt: "2026-08-07T00:00:30.000Z" }),
      event({ eventId: "e2", occurredAt: "2026-08-07T00:02:00.000Z" }),
    ];

    const flow = reconstructFlow(events, "corr-1");
    expect(flow.map((e) => e.eventId)).toEqual(["e1", "e2", "e3"]);
  });

  it("해당 correlationId 이벤트가 없으면 빈 배열을 반환한다", () => {
    expect(reconstructFlow([event({})], "corr-없음")).toEqual([]);
  });
});
