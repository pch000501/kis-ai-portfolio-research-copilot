import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { submitProposal } from "@/services/order-orchestrator";

export const dynamic = "force-dynamic";

/**
 * 실행 직전 재검사 + 실제 KIS 제출 (P2, 2026-08-10 사용자 승인 하에 장중 실제 체결 확인 완료).
 * approve와 별도 엔드포인트인 이유: "승인"과 "제출"을 같은 요청으로 묶지 않아야 승인 직후
 * 자동 제출되는 구조를 코드 레벨에서 원천 차단할 수 있다(PM_GUIDE 완전자동매매 금지 원칙).
 */
export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  try {
    const result = await submitProposal(id, randomUUID());

    if (result.outcome === "NOT_FOUND") {
      return NextResponse.json({ error: `주문안을 찾을 수 없음: ${id}` }, { status: 404 });
    }
    if (result.outcome === "DUPLICATE_BLOCKED") {
      return NextResponse.json(result, { status: 409 });
    }
    if (result.outcome === "RECHECK_FAILED") {
      return NextResponse.json(result, { status: 422 });
    }
    return NextResponse.json(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : "알 수 없는 오류";
    return NextResponse.json({ error: message }, { status: 409 });
  }
}
