import Link from "next/link";
import { headers } from "next/headers";
import type { MorningBriefResult } from "@/services/morning-brief";
import type { AIBriefing, BriefingSection } from "@/types/ai-briefing";
import type { CandidateEvaluationResult } from "@/types/rule-engine";
import type { PortfolioSnapshot } from "@/types/portfolio";

/** 매 요청마다 실제 KIS 모의 API를 조회한다 — 정적 생성 대상이 아니다. */
export const dynamic = "force-dynamic";

const SECTION_LABELS: Record<BriefingSection["sectionId"], string> = {
  MARKET_SUMMARY: "시장 요약",
  PORTFOLIO_INTERPRETATION: "포트폴리오 해석",
  CANDIDATE_RATIONALE: "후보 근거",
  RISK_WARNING: "위험 경고",
  DATA_WARNING: "데이터 경고",
  REVIEW_QUESTION: "검토 질문",
};

function formatWeight(weight: number | null): string {
  return weight === null ? "미확정" : `${(weight * 100).toFixed(1)}%`;
}

function PortfolioSnapshotView({ snapshot }: { snapshot: PortfolioSnapshot }) {
  return (
    <section style={{ marginTop: "2rem" }}>
      <h2>포트폴리오 스냅샷</h2>
      <p>
        데이터 완전성: <strong>{snapshot.dataCompleteness}</strong>
        {snapshot.dataCompleteness !== "COMPLETE" && (
          <span style={{ color: "#b45309" }}> — 일부 데이터가 누락되어 아래 수치가 과소평가됐을 수 있습니다.</span>
        )}
      </p>
      <table style={{ borderCollapse: "collapse", width: "100%" }}>
        <tbody>
          <tr>
            <td style={{ padding: "0.25rem 0.5rem 0.25rem 0" }}>총 평가금액</td>
            <td>{snapshot.totalMarketValueKRW.toLocaleString("ko-KR")}원</td>
          </tr>
          <tr>
            <td style={{ padding: "0.25rem 0.5rem 0.25rem 0" }}>국내주식 비중</td>
            <td>{formatWeight(snapshot.domesticWeight)}</td>
          </tr>
          <tr>
            <td style={{ padding: "0.25rem 0.5rem 0.25rem 0" }}>해외주식 비중</td>
            <td>{formatWeight(snapshot.overseasWeight)}</td>
          </tr>
          <tr>
            <td style={{ padding: "0.25rem 0.5rem 0.25rem 0" }}>현금 비중</td>
            <td>{formatWeight(snapshot.cashWeight)}</td>
          </tr>
          <tr>
            <td style={{ padding: "0.25rem 0.5rem 0.25rem 0" }}>일간 수익률</td>
            <td>{snapshot.dailyReturn ?? "미확정 (계산 정책 미확정)"}</td>
          </tr>
          <tr>
            <td style={{ padding: "0.25rem 0.5rem 0.25rem 0" }}>최대낙폭</td>
            <td>{snapshot.maxDrawdown ?? "미확정 (계산 정책 미확정)"}</td>
          </tr>
        </tbody>
      </table>
      <p style={{ fontSize: "0.85rem", color: "#666" }}>
        데이터 기준 시각(가장 오래된 입력): {snapshot.inputDataAsOf} · 계산 시각: {snapshot.calculatedAt}
      </p>
    </section>
  );
}

function CandidatesView({ candidates }: { candidates: readonly CandidateEvaluationResult[] }) {
  return (
    <section style={{ marginTop: "2rem" }}>
      <h2>리밸런싱 후보</h2>
      {candidates.length === 0 ? (
        <p>이번 평가에서 Rule Engine 후보가 없습니다.</p>
      ) : (
        <ul>
          {candidates.map((candidate) => (
            <li key={`${candidate.internalMarket}:${candidate.symbol}`} style={{ marginBottom: "0.75rem" }}>
              <strong>{candidate.symbol}</strong> ({candidate.internalMarket}) — 최종 판정:{" "}
              <strong>{candidate.overallStatus}</strong>
              <ul>
                {candidate.evaluations.map((evaluation) => (
                  <li key={evaluation.evaluationId} style={{ fontSize: "0.85rem", color: "#555" }}>
                    {evaluation.ruleId} ({evaluation.ruleVersion}): {evaluation.resultStatus} — {evaluation.detail}
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function BriefingSectionCard({ section }: { section: BriefingSection }) {
  return (
    <div style={{ marginBottom: "1rem", padding: "0.75rem", border: "1px solid #ddd", borderRadius: 6 }}>
      <strong>{SECTION_LABELS[section.sectionId]}</strong>
      {section.isHold && <span style={{ marginLeft: 8, color: "#b45309" }}>[판단 보류]</span>}
      <p style={{ margin: "0.5rem 0" }}>{section.content}</p>
      {section.evidence.length > 0 && (
        <details>
          <summary style={{ fontSize: "0.8rem", color: "#666", cursor: "pointer" }}>
            근거 {section.evidence.length}건
          </summary>
          <ul style={{ fontSize: "0.8rem", color: "#666" }}>
            {section.evidence.map((link, index) => (
              <li key={index}>
                {link.field} = {link.value}
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

function AiBriefingView({ briefing }: { briefing: AIBriefing }) {
  return (
    <section style={{ marginTop: "2rem" }}>
      <h2>AI 브리핑</h2>
      <p
        style={{
          fontSize: "0.85rem",
          color: briefing.validationStatus === "VALID" ? "#15803d" : "#b91c1c",
        }}
      >
        검증 상태: {briefing.validationStatus} · 생성기: {briefing.modelVersion} (실제 LLM 미연결, 결정론적 템플릿)
      </p>
      {briefing.sections.map((section, index) => (
        <BriefingSectionCard key={index} section={section} />
      ))}
    </section>
  );
}

/**
 * KisGateway/token-manager는 프로세스 전역에서 토큰을 단일 경로로만 발급해야 한다
 * (docs/07 §6.2). Server Component에서 buildMorningBrief()를 직접 호출하면 이 페이지와
 * /api/morning-brief 라우트가 서로 다른 번들 모듈 인스턴스를 가질 수 있어(Next.js/Turbopack
 * dev 모드에서 실제로 관측됨 — 토큰 캐시가 공유되지 않아 각자 새 토큰을 발급받으려다 KIS
 * 서버에서 HTTP 403을 받음) 반드시 API 라우트를 통해서만 호출한다.
 */
async function fetchMorningBrief(): Promise<MorningBriefResult> {
  const headerList = await headers();
  const host = headerList.get("host") ?? "localhost:3000";
  const protocol = host.startsWith("localhost") || host.startsWith("127.0.0.1") ? "http" : "https";

  const res = await fetch(`${protocol}://${host}/api/morning-brief`, { cache: "no-store" });
  const body = await res.json();

  if (!res.ok) {
    throw new Error(typeof body?.error === "string" ? body.error : `HTTP ${res.status}`);
  }
  return body as MorningBriefResult;
}

export default async function Home() {
  let errorMessage: string | null = null;
  let result: MorningBriefResult | null = null;

  try {
    result = await fetchMorningBrief();
  } catch (error) {
    errorMessage = error instanceof Error ? error.message : "알 수 없는 오류";
  }

  return (
    <main style={{ maxWidth: 720, margin: "3rem auto", padding: "0 1.5rem", fontFamily: "sans-serif", lineHeight: 1.6 }}>
      <h1>KIS AI Global Portfolio Research Copilot</h1>
      <p style={{ color: "#666" }}>
        한국투자증권 모의투자 기반 Morning Brief (US-01). 설계 문서는{" "}
        <a href="https://github.com/pch000501/kis-ai-portfolio-research-copilot/tree/main/docs">docs/</a>
        에서 확인할 수 있습니다. <Link href="/order-review">리밸런싱 후보 검토 →</Link>
      </p>

      {errorMessage ? (
        <section style={{ marginTop: "2rem", padding: "1rem", border: "1px solid #b91c1c", borderRadius: 6 }}>
          <h2>조회 실패</h2>
          <p>Morning Brief를 생성하지 못했습니다: {errorMessage}</p>
          <p style={{ fontSize: "0.85rem", color: "#666" }}>
            로컬 .env에 모의투자 인증정보가 설정되어 있는지 확인하세요.
          </p>
        </section>
      ) : (
        result && (
          <>
            <PortfolioSnapshotView snapshot={result.snapshot} />
            <CandidatesView candidates={result.candidateEvaluations} />
            <AiBriefingView briefing={result.briefing} />
            <p style={{ marginTop: "1.5rem", fontSize: "0.85rem" }}>
              <Link href={`/audit-log?correlationId=${encodeURIComponent(result.correlationId)}`}>
                이 조회의 감사 기록 보기 →
              </Link>
            </p>
          </>
        )
      )}
    </main>
  );
}
