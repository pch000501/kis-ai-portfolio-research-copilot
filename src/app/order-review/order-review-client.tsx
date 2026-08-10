"use client";

import Link from "next/link";
import { type FormEvent, useState } from "react";

interface RuleEvaluationView {
  ruleId: string;
  ruleVersion: string;
  resultStatus: string;
  detail: string;
}

interface CandidateEvaluationView {
  internalMarket: string;
  symbol: string;
  overallStatus: string;
  evaluations: RuleEvaluationView[];
}

export interface OrderProposalView {
  proposalId: string;
  proposalVersion: number;
  internalMarket: string;
  symbol: string;
  side: "BUY" | "SELL";
  quantity: number;
  estimatedAmount: number;
  status: string;
}

interface ReviewResponse {
  correlationId: string;
  outcome: "PROPOSAL_CREATED" | "NOT_CANDIDATE" | "NOT_SIZEABLE";
  evaluation: CandidateEvaluationView;
  proposal?: OrderProposalView;
}

const RESULT_STATUS_LABELS: Record<string, string> = {
  CANDIDATE: "후보(조건 충족)",
  WARNING: "경고",
  HOLD: "보류",
  BLOCKED: "차단",
  INSUFFICIENT_DATA: "데이터 부족",
};

export default function OrderReviewClient({ initialProposals }: { initialProposals: OrderProposalView[] }) {
  const [internalMarket, setInternalMarket] = useState("KR_EQUITY");
  const [symbol, setSymbol] = useState("");
  const [targetWeightPct, setTargetWeightPct] = useState("");
  const [reviewResult, setReviewResult] = useState<ReviewResponse | null>(null);
  const [reviewError, setReviewError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [proposals, setProposals] = useState<OrderProposalView[]>(initialProposals);
  const [proposalsError, setProposalsError] = useState<string | null>(null);

  async function loadProposals() {
    try {
      const res = await fetch("/api/order-proposals", { cache: "no-store" });
      const body = await res.json();
      if (!res.ok) throw new Error(typeof body?.error === "string" ? body.error : `HTTP ${res.status}`);
      setProposals(body.proposals ?? []);
      setProposalsError(null);
    } catch (error) {
      setProposalsError(error instanceof Error ? error.message : "알 수 없는 오류");
    }
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setIsSubmitting(true);
    setReviewError(null);
    setReviewResult(null);

    const targetWeight = Number(targetWeightPct) / 100;
    try {
      const res = await fetch("/api/order-proposals", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ internalMarket, symbol, targetWeight }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(typeof body?.error === "string" ? body.error : `HTTP ${res.status}`);
      setReviewResult(body);
      await loadProposals();
    } catch (error) {
      setReviewError(error instanceof Error ? error.message : "알 수 없는 오류");
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleSubmitOrder(proposal: OrderProposalView) {
    const confirmed = window.confirm(
      `실제 모의투자 계좌에 주문을 접수합니다.\n${proposal.symbol} ${proposal.side} ${proposal.quantity}주 (예상 ${proposal.estimatedAmount.toLocaleString("ko-KR")}원)\n계속할까요?`,
    );
    if (!confirmed) return;

    try {
      const res = await fetch(`/api/order-proposals/${proposal.proposalId}/submit`, { method: "POST" });
      const body = await res.json();
      if (!res.ok) throw new Error(typeof body?.error === "string" ? body.error : `HTTP ${res.status}`);
      window.alert(`제출 결과: ${body.outcome}`);
      await loadProposals();
    } catch (error) {
      window.alert(`제출 실패: ${error instanceof Error ? error.message : "알 수 없는 오류"}`);
    }
  }

  async function handleDecision(proposalId: string, decision: "approve" | "reject") {
    const approvedBy = window.prompt("승인/거절 주체(사용자 식별자)를 입력하세요:", "user-1");
    if (!approvedBy) return;

    try {
      const res = await fetch(`/api/order-proposals/${proposalId}/${decision}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ approvedBy }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(typeof body?.error === "string" ? body.error : `HTTP ${res.status}`);
      await loadProposals();
    } catch (error) {
      window.alert(`처리 실패: ${error instanceof Error ? error.message : "알 수 없는 오류"}`);
    }
  }

  return (
    <main style={{ maxWidth: 720, margin: "3rem auto", padding: "0 1.5rem", fontFamily: "sans-serif", lineHeight: 1.6 }}>
      <h1>리밸런싱 후보 검토 (US-02 / US-03)</h1>
      <p style={{ color: "#666" }}>
        <Link href="/">← Morning Brief로 돌아가기</Link>
      </p>
      <p style={{ fontSize: "0.85rem", color: "#b45309", padding: "0.75rem", border: "1px solid #fcd34d", borderRadius: 6 }}>
        목표 비중은 아직 시스템에서 확정되어 있지 않습니다(docs/01 4장 미확정 사항). 아래 입력은
        검토 목적의 가설 값이며 승인된 목표 비중이 아닙니다. 주문 규모 산정 방식(비중 편차만큼
        전량 리밸런싱)도 가설 상태입니다(docs/07 §3.1).
      </p>

      <section style={{ marginTop: "1.5rem" }}>
        <h2>후보 평가</h2>
        <form onSubmit={handleSubmit} style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap", alignItems: "center" }}>
          <select value={internalMarket} onChange={(event) => setInternalMarket(event.target.value)}>
            <option value="KR_EQUITY">국내(KR_EQUITY)</option>
            <option value="US_NASDAQ">미국(US_NASDAQ)</option>
          </select>
          <input
            type="text"
            placeholder="종목코드 (예: 005930)"
            value={symbol}
            onChange={(event) => setSymbol(event.target.value)}
            required
          />
          <input
            type="number"
            placeholder="목표 비중 %"
            min={0}
            max={100}
            step="0.1"
            value={targetWeightPct}
            onChange={(event) => setTargetWeightPct(event.target.value)}
            required
          />
          <button type="submit" disabled={isSubmitting}>
            {isSubmitting ? "평가 중..." : "후보 평가"}
          </button>
        </form>

        {reviewError && <p style={{ color: "#b91c1c" }}>평가 실패: {reviewError}</p>}

        {reviewResult && (
          <div style={{ marginTop: "1rem", padding: "0.75rem", border: "1px solid #ddd", borderRadius: 6 }}>
            <p>
              <strong>{reviewResult.evaluation.symbol}</strong> ({reviewResult.evaluation.internalMarket}) — 최종
              판정: <strong>{reviewResult.evaluation.overallStatus}</strong>
            </p>
            <ul style={{ fontSize: "0.85rem", color: "#555" }}>
              {reviewResult.evaluation.evaluations.map((evaluation) => (
                <li key={evaluation.ruleId}>
                  {evaluation.ruleId} ({evaluation.ruleVersion}):{" "}
                  {RESULT_STATUS_LABELS[evaluation.resultStatus] ?? evaluation.resultStatus} — {evaluation.detail}
                </li>
              ))}
            </ul>
            {reviewResult.outcome === "PROPOSAL_CREATED" && reviewResult.proposal && (
              <p style={{ color: "#15803d" }}>
                주문안 생성됨: {reviewResult.proposal.side} {reviewResult.proposal.quantity}주 (예상{" "}
                {reviewResult.proposal.estimatedAmount.toLocaleString("ko-KR")}원) — 아래 목록에서 승인/거절하세요.
              </p>
            )}
            {reviewResult.outcome === "NOT_CANDIDATE" && (
              <p style={{ color: "#b45309" }}>Rule Engine이 후보로 확정하지 않았습니다(위 판정 사유 참고).</p>
            )}
            {reviewResult.outcome === "NOT_SIZEABLE" && (
              <p style={{ color: "#b45309" }}>
                후보 조건은 충족했지만 가격/환율 정보가 부족해 주문 규모를 산정하지 못했습니다.
              </p>
            )}
          </div>
        )}
      </section>

      <section style={{ marginTop: "2rem" }}>
        <h2>주문안 목록</h2>
        {proposalsError && <p style={{ color: "#b91c1c" }}>불러오기 실패: {proposalsError}</p>}
        {proposals.length === 0 ? (
          <p>생성된 주문안이 없습니다.</p>
        ) : (
          <ul>
            {proposals.map((proposal) => (
              <li
                key={proposal.proposalId}
                style={{ marginBottom: "1rem", padding: "0.5rem", border: "1px solid #eee", borderRadius: 6 }}
              >
                <p>
                  <strong>{proposal.symbol}</strong> ({proposal.internalMarket}) {proposal.side} {proposal.quantity}
                  주 · 예상 {proposal.estimatedAmount.toLocaleString("ko-KR")}원 · 상태:{" "}
                  <strong>{proposal.status}</strong> (v{proposal.proposalVersion})
                </p>
                {proposal.status === "PROPOSED" && (
                  <div style={{ display: "flex", gap: "0.5rem" }}>
                    <button type="button" onClick={() => handleDecision(proposal.proposalId, "approve")}>
                      승인
                    </button>
                    <button type="button" onClick={() => handleDecision(proposal.proposalId, "reject")}>
                      거절
                    </button>
                  </div>
                )}
                {proposal.status === "APPROVED" && (
                  <button type="button" onClick={() => handleSubmitOrder(proposal)}>
                    실제 주문 제출 (국내 매수만 지원)
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
