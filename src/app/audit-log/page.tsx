import Link from "next/link";
import { headers } from "next/headers";
import type { AuditEvent } from "@/types/audit";

/** 인메모리 저장소를 읽는다 — 캐시 대상이 아니다. */
export const dynamic = "force-dynamic";

interface AuditLogResponse {
  correlationId: string;
  events: AuditEvent[];
}

const EVENT_TYPE_LABELS: Record<AuditEvent["eventType"], string> = {
  QUERY: "조회",
  CALCULATION: "계산",
  RULE_EVAL: "규칙 판정",
  AI_BRIEFING: "AI 브리핑",
  APPROVAL: "승인",
  PREFLIGHT: "재검사",
  ORDER: "주문",
  ERROR: "오류",
};

/**
 * page.tsx(Home)와 동일한 이유로 API 라우트를 fetch로만 호출한다 — 이 페이지가
 * services/audit-log/store를 직접 import하면 라우트 핸들러와 별개 모듈 인스턴스가 될 수
 * 있어(Turbopack dev 모드에서 실측, docs/07 §3.1 참고) 방금 기록된 이벤트가 안 보일 수
 * 있다. 라우트 하나로 저장소 접근을 강제해 항상 같은 인메모리 배열을 읽게 한다.
 */
async function fetchAuditLog(correlationId: string): Promise<AuditLogResponse> {
  const headerList = await headers();
  const host = headerList.get("host") ?? "localhost:3000";
  const protocol = host.startsWith("localhost") || host.startsWith("127.0.0.1") ? "http" : "https";

  const res = await fetch(`${protocol}://${host}/api/audit-log?correlationId=${encodeURIComponent(correlationId)}`, {
    cache: "no-store",
  });
  const body = await res.json();

  if (!res.ok) {
    throw new Error(typeof body?.error === "string" ? body.error : `HTTP ${res.status}`);
  }
  return body as AuditLogResponse;
}

export default async function AuditLogPage({
  searchParams,
}: {
  searchParams: Promise<{ correlationId?: string }>;
}) {
  const { correlationId } = await searchParams;

  let events: AuditEvent[] = [];
  let errorMessage: string | null = null;

  if (correlationId) {
    try {
      const result = await fetchAuditLog(correlationId);
      events = result.events;
    } catch (error) {
      errorMessage = error instanceof Error ? error.message : "알 수 없는 오류";
    }
  }

  return (
    <main style={{ maxWidth: 720, margin: "3rem auto", padding: "0 1.5rem", fontFamily: "sans-serif", lineHeight: 1.6 }}>
      <h1>감사 로그</h1>
      <p style={{ color: "#666" }}>
        <Link href="/">← Morning Brief로 돌아가기</Link>
      </p>

      {!correlationId ? (
        <p>
          조회할 흐름의 correlationId가 없습니다. Morning Brief 화면의 &ldquo;감사 기록 보기&rdquo; 링크로 들어와
          주세요.
        </p>
      ) : errorMessage ? (
        <p style={{ color: "#b91c1c" }}>감사 로그를 불러오지 못했습니다: {errorMessage}</p>
      ) : (
        <>
          <p style={{ fontSize: "0.85rem", color: "#666" }}>
            correlationId: {correlationId} · {events.length}건
          </p>
          {events.length === 0 ? (
            <p>이 correlationId로 기록된 이벤트가 없습니다(서버가 재시작되면 인메모리 로그는 사라집니다).</p>
          ) : (
            <ol style={{ paddingLeft: "1.25rem" }}>
              {events.map((event) => (
                <li key={event.eventId} style={{ marginBottom: "1rem" }}>
                  <strong>{EVENT_TYPE_LABELS[event.eventType]}</strong>
                  <span style={{ color: "#666" }}>
                    {" "}
                    · {event.actor} · {event.occurredAt}
                  </span>
                  <p style={{ margin: "0.25rem 0" }}>{event.summary}</p>
                  <p style={{ fontSize: "0.8rem", color: "#888" }}>
                    {event.relatedEntityType}:{event.relatedEntityId}
                    {event.relatedVersions && (
                      <>
                        {" "}
                        ·{" "}
                        {Object.entries(event.relatedVersions)
                          .map(([key, value]) => `${key}=${value}`)
                          .join(", ")}
                      </>
                    )}
                  </p>
                </li>
              ))}
            </ol>
          )}
        </>
      )}
    </main>
  );
}
