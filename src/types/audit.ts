/**
 * Audit Log 타입 (docs/08 §7.2 AuditEvent, docs/01 FR-09).
 *
 * 보존기간과 접근통제는 아직 미확정이다(docs/01 NFR-02: "운영 전까지 미확정임을 명시한다").
 * 이 타입과 인메모리 저장소(src/services/audit-log)는 그 전제 위에서 만든 1차 구현이며,
 * 실제 durable storage(DB 등)는 별도 결정 사항이다.
 */

export type AuditEventType =
  | "QUERY"
  | "CALCULATION"
  | "RULE_EVAL"
  | "AI_BRIEFING"
  | "APPROVAL"
  | "PREFLIGHT"
  | "ORDER"
  | "ERROR";

export type AuditActor = "USER" | "SYSTEM" | "AI";

export interface AuditEvent {
  eventId: string;
  /** 하나의 사용자 흐름 전체를 묶는 ID (docs/08 §7.2). */
  correlationId: string;
  eventType: AuditEventType;
  actor: AuditActor;
  occurredAt: string;
  relatedEntityType: string;
  relatedEntityId: string;
  /** 규칙/AI 모델·프롬프트/주문안 버전 등 감사 대상 버전 정보(FR-09 AC). */
  relatedVersions: Readonly<Record<string, string>> | null;
  /** 마스킹된 요약. 인증정보·전체 계좌번호는 포함할 수 없다(create-event.ts가 강제). */
  summary: string;
}
