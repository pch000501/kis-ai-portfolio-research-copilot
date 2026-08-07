import type { AuditActor, AuditEvent, AuditEventType } from "@/types/audit";
import { detectUnmaskedSensitiveData } from "./sensitive-data-guard";

export interface CreateAuditEventInput {
  eventId: string;
  correlationId: string;
  eventType: AuditEventType;
  actor: AuditActor;
  occurredAt: string;
  relatedEntityType: string;
  relatedEntityId: string;
  relatedVersions?: Readonly<Record<string, string>>;
  summary: string;
}

/**
 * 민감정보 가드를 통과해야만 이벤트가 생성된다 — 실패 시 안전하게 중단한다
 * (PM_GUIDE 7.2, FR-09 AC "로그에 인증정보나 전체 계좌번호가 존재하지 않는다").
 * 조용히 마스킹해서 통과시키지 않고 예외를 던진다 — 호출자가 summary를 잘못 구성했다는
 * 신호이므로 그 자리에서 고쳐야 한다.
 */
export function createAuditEvent(input: CreateAuditEventInput): AuditEvent {
  const detected = detectUnmaskedSensitiveData(input.summary);
  if (detected.length > 0) {
    throw new Error(`감사 이벤트 summary에 마스킹되지 않은 민감정보로 의심되는 값이 있음: ${detected.join(", ")}`);
  }

  return {
    eventId: input.eventId,
    correlationId: input.correlationId,
    eventType: input.eventType,
    actor: input.actor,
    occurredAt: input.occurredAt,
    relatedEntityType: input.relatedEntityType,
    relatedEntityId: input.relatedEntityId,
    relatedVersions: input.relatedVersions ?? null,
    summary: input.summary,
  };
}
