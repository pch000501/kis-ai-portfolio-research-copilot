import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { decideProposal } from "@/services/order-orchestrator";

export const dynamic = "force-dynamic";

interface DecisionRequestBody {
  approvedBy?: unknown;
}

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const body = (await request.json().catch(() => ({}))) as DecisionRequestBody;
  const approvedBy = typeof body.approvedBy === "string" && body.approvedBy.trim() !== "" ? body.approvedBy : null;

  if (!approvedBy) {
    return NextResponse.json({ error: "approvedBy(string)가 필요합니다." }, { status: 400 });
  }

  try {
    const result = decideProposal({
      proposalId: id,
      decision: "APPROVED",
      approvedBy,
      correlationId: randomUUID(),
    });

    if (result.outcome === "NOT_FOUND") {
      return NextResponse.json({ error: `주문안을 찾을 수 없음: ${id}` }, { status: 404 });
    }
    return NextResponse.json(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : "알 수 없는 오류";
    return NextResponse.json({ error: message }, { status: 409 });
  }
}
