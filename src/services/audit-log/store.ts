/**
 * 임시 인메모리 감사 로그 저장소.
 *
 * 보존기간과 접근통제가 아직 미확정이라(docs/01 NFR-02 "운영 전까지 미확정임을 명시한다")
 * 실제 durable storage(DB 등)를 아직 붙이지 않았다 — 프로세스가 재시작되면 전부 사라진다.
 * 운영 전환 시 반드시 영속 저장소로 교체해야 한다. rate-limiter.ts와 동일하게 모듈 전역
 * 상태를 쓴다(이 프로젝트에서 상태를 갖는 인프라 계층의 관례).
 */
import type { AuditEvent } from "@/types/audit";

let events: AuditEvent[] = [];

export function appendAuditEvent(event: AuditEvent): void {
  events.push(event);
}

export function getAllAuditEvents(): readonly AuditEvent[] {
  return events;
}

export function getAuditEventsByCorrelationId(correlationId: string): readonly AuditEvent[] {
  return events.filter((event) => event.correlationId === correlationId);
}

/** 테스트 전용 — 모듈 전역 상태를 초기화한다. */
export function resetAuditLogForTests(): void {
  events = [];
}
