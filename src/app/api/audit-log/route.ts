import { NextResponse } from "next/server";
import { reconstructFlow } from "@/domain/audit-log";
import { getAllAuditEvents } from "@/services/audit-log/store";

/** 인메모리 저장소를 읽는다 — 프로세스 재시작 시 사라진다(NFR-02 미확정). */
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const correlationId = searchParams.get("correlationId");

  if (!correlationId) {
    return NextResponse.json({ error: "correlationId 쿼리 파라미터가 필요합니다." }, { status: 400 });
  }

  const events = reconstructFlow(getAllAuditEvents(), correlationId);
  return NextResponse.json({ correlationId, events });
}
