import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { recordError } from "@/domain/audit-log/record-helpers";
import { appendAuditEvent } from "@/services/audit-log/store";
import { buildMorningBrief } from "@/services/morning-brief";

/** 매 호출마다 실제 KIS 모의 API를 조회한다 — 정적 생성/캐시 대상이 아니다. */
export const dynamic = "force-dynamic";

export async function GET() {
  const correlationId = randomUUID();

  try {
    const result = await buildMorningBrief(correlationId);
    return NextResponse.json(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : "알 수 없는 오류";

    try {
      appendAuditEvent(
        recordError({
          eventId: randomUUID(),
          correlationId,
          occurredAt: new Date().toISOString(),
          relatedEntityType: "MorningBrief",
          relatedEntityId: correlationId,
          summary: message,
        }),
      );
    } catch {
      // 감사 이벤트 기록 자체가 실패해도(예: summary가 민감정보 가드에 걸림) 사용자 응답은 계속 내려간다.
    }

    return NextResponse.json({ correlationId, error: message }, { status: 500 });
  }
}
