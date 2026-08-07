import type { AuditEvent } from "@/types/audit";

/** 하나의 correlationId에 속한 이벤트만 시간순으로 재구성한다(FR-09: 전 과정 재구성). */
export function reconstructFlow(events: readonly AuditEvent[], correlationId: string): readonly AuditEvent[] {
  return events
    .filter((event) => event.correlationId === correlationId)
    .slice()
    .sort((a, b) => (a.occurredAt < b.occurredAt ? -1 : a.occurredAt > b.occurredAt ? 1 : 0));
}
