import { beforeEach, describe, expect, it } from "vitest";
import {
  appendAuditEvent,
  getAllAuditEvents,
  getAuditEventsByCorrelationId,
  resetAuditLogForTests,
} from "@/services/audit-log/store";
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

describe("in-memory audit log store", () => {
  beforeEach(() => {
    resetAuditLogForTests();
  });

  it("append한 이벤트를 전체 조회할 수 있다", () => {
    appendAuditEvent(event({ eventId: "e1" }));
    appendAuditEvent(event({ eventId: "e2" }));
    expect(getAllAuditEvents().map((e) => e.eventId)).toEqual(["e1", "e2"]);
  });

  it("correlationId로 필터링해 조회할 수 있다", () => {
    appendAuditEvent(event({ eventId: "e1", correlationId: "corr-1" }));
    appendAuditEvent(event({ eventId: "e2", correlationId: "corr-2" }));
    expect(getAuditEventsByCorrelationId("corr-1").map((e) => e.eventId)).toEqual(["e1"]);
  });

  it("resetAuditLogForTests 이후에는 비어 있다", () => {
    appendAuditEvent(event({ eventId: "e1" }));
    resetAuditLogForTests();
    expect(getAllAuditEvents()).toEqual([]);
  });
});
