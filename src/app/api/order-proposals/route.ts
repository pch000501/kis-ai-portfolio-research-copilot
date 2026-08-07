import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { recordError } from "@/domain/audit-log/record-helpers";
import { appendAuditEvent } from "@/services/audit-log/store";
import { getLatestProposals } from "@/services/order-orchestrator";
import { reviewCandidate } from "@/services/order-review";

/** 실제 KIS 모의 API를 매번 조회한다 — 정적 생성 대상이 아니다. */
export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({ proposals: getLatestProposals() });
}

interface CreateProposalRequestBody {
  internalMarket?: unknown;
  symbol?: unknown;
  targetWeight?: unknown;
}

export async function POST(request: Request) {
  const correlationId = randomUUID();
  const body = (await request.json().catch(() => ({}))) as CreateProposalRequestBody;

  const { internalMarket, symbol, targetWeight } = body;
  if (
    typeof internalMarket !== "string" ||
    typeof symbol !== "string" ||
    typeof targetWeight !== "number" ||
    !Number.isFinite(targetWeight) ||
    targetWeight < 0 ||
    targetWeight > 1
  ) {
    return NextResponse.json(
      { error: "internalMarket(string), symbol(string), targetWeight(0~1 숫자)가 필요합니다." },
      { status: 400 },
    );
  }

  try {
    const result = await reviewCandidate({ internalMarket, symbol, targetWeight, correlationId });
    return NextResponse.json({ correlationId, ...result });
  } catch (error) {
    const message = error instanceof Error ? error.message : "알 수 없는 오류";

    try {
      appendAuditEvent(
        recordError({
          eventId: randomUUID(),
          correlationId,
          occurredAt: new Date().toISOString(),
          relatedEntityType: "OrderProposal",
          relatedEntityId: `${internalMarket}:${symbol}`,
          summary: message,
        }),
      );
    } catch {
      // 감사 이벤트 기록 실패가 사용자 응답을 막지 않는다.
    }

    return NextResponse.json({ correlationId, error: message }, { status: 500 });
  }
}
