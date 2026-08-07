import type { EvidenceLink } from "@/types/ai-briefing";
import type { BriefingInput } from "./briefing-input";
import { getByPath } from "./get-by-path";
import type { RawBriefingOutput, RawBriefingSection } from "./output-schema";

/**
 * AI 모델 자체는 아직 미확정이라(docs/01 4장) 실제 LLM을 연결하지 않는다. 대신 타입이
 * 허용하는 필드만 채워 넣는 결정론적 템플릿 생성기를 1차 구현으로 둔다 — 코드 경로 자체에
 * "제공되지 않은 숫자를 생성"할 방법이 없으므로(evidenceFor가 항상 BriefingInput에서 실제
 * 값을 읽어온다) FR-06 AC를 구조적으로 만족한다. 실제 LLM으로 교체해도 출력 계약
 * (RawBriefingOutputSchema + validateBriefingOutput)은 그대로 방어선 역할을 한다.
 */
export const TEMPLATE_GENERATOR_VERSION = "template-rule-based@0.1";

function evidenceFor(input: BriefingInput, field: string): EvidenceLink {
  const value = getByPath(input, field);
  if (value === null || value === undefined) {
    throw new Error(`evidenceFor: "${field}" 값이 없음 — 판단 보류(isHold) 섹션으로 처리해야 함`);
  }
  return { field, value: String(value) };
}

function buildMarketSummarySection(): RawBriefingSection {
  return {
    sectionId: "MARKET_SUMMARY",
    isHold: true,
    content: "시장 요약에 필요한 시세/지수 데이터가 아직 브리핑 입력에 연결되지 않아 판단 보류.",
    evidence: [],
  };
}

function buildPortfolioInterpretationSection(input: BriefingInput): RawBriefingSection {
  const snapshot = input.portfolioSnapshot;
  if (snapshot.dataCompleteness === "INSUFFICIENT") {
    return {
      sectionId: "PORTFOLIO_INTERPRETATION",
      isHold: true,
      content: "포트폴리오 평가금액을 계산할 수 있는 데이터가 부족해 판단 보류.",
      evidence: [],
    };
  }

  const parts: string[] = [`총 평가금액 ${snapshot.totalMarketValueKRW}원`];
  const evidence: EvidenceLink[] = [evidenceFor(input, "portfolioSnapshot.totalMarketValueKRW")];

  if (snapshot.cashWeight !== null) {
    parts.push(`현금 비중 ${(snapshot.cashWeight * 100).toFixed(1)}%`);
    evidence.push(evidenceFor(input, "portfolioSnapshot.cashWeight"));
  }
  if (snapshot.domesticWeight !== null) {
    parts.push(`국내주식 비중 ${(snapshot.domesticWeight * 100).toFixed(1)}%`);
    evidence.push(evidenceFor(input, "portfolioSnapshot.domesticWeight"));
  }
  if (snapshot.overseasWeight !== null) {
    parts.push(`해외주식 비중 ${(snapshot.overseasWeight * 100).toFixed(1)}%`);
    evidence.push(evidenceFor(input, "portfolioSnapshot.overseasWeight"));
  }

  const partialNote = snapshot.dataCompleteness === "PARTIAL" ? " (일부 데이터 누락으로 과소평가됐을 수 있음)" : "";

  return {
    sectionId: "PORTFOLIO_INTERPRETATION",
    isHold: false,
    content: parts.join(", ") + partialNote,
    evidence,
  };
}

function buildCandidateRationaleSections(input: BriefingInput): RawBriefingSection[] {
  if (input.candidateEvaluations.length === 0) {
    return [
      {
        sectionId: "CANDIDATE_RATIONALE",
        isHold: false,
        content: "이번 평가에서 Rule Engine 후보가 없음.",
        evidence: [evidenceFor(input, "candidateEvaluations.length")],
      },
    ];
  }

  return input.candidateEvaluations.map((candidate, index) => ({
    sectionId: "CANDIDATE_RATIONALE",
    isHold: false,
    content: `${candidate.symbol}: Rule Engine 최종 판정 ${candidate.overallStatus}`,
    evidence: [
      evidenceFor(input, `candidateEvaluations.${index}.symbol`),
      evidenceFor(input, `candidateEvaluations.${index}.overallStatus`),
    ],
  }));
}

function buildRiskWarningSection(input: BriefingInput): RawBriefingSection {
  const flagged = input.candidateEvaluations
    .map((candidate, index) => ({ candidate, index }))
    .filter(({ candidate }) => candidate.overallStatus === "BLOCKED" || candidate.overallStatus === "WARNING");

  if (flagged.length === 0) {
    return {
      sectionId: "RISK_WARNING",
      isHold: false,
      content: `평가된 ${input.candidateEvaluations.length}개 후보 중 경고·차단 상태 없음.`,
      evidence: [evidenceFor(input, "candidateEvaluations.length")],
    };
  }

  return {
    sectionId: "RISK_WARNING",
    isHold: false,
    content: flagged.map(({ candidate }) => `${candidate.symbol}: ${candidate.overallStatus}`).join(", "),
    evidence: flagged.flatMap(({ index }) => [
      evidenceFor(input, `candidateEvaluations.${index}.symbol`),
      evidenceFor(input, `candidateEvaluations.${index}.overallStatus`),
    ]),
  };
}

function buildDataWarningSection(input: BriefingInput): RawBriefingSection {
  const snapshot = input.portfolioSnapshot;
  const evidence: EvidenceLink[] = [evidenceFor(input, "portfolioSnapshot.dataCompleteness")];

  if (snapshot.dataCompleteness === "COMPLETE") {
    return {
      sectionId: "DATA_WARNING",
      isHold: false,
      content: "데이터 누락 없음(COMPLETE).",
      evidence,
    };
  }

  const incomplete: string[] = [];
  if (!snapshot.domesticStock.complete) {
    incomplete.push("국내주식");
    evidence.push(evidenceFor(input, "portfolioSnapshot.domesticStock.complete"));
  }
  if (!snapshot.overseasStock.complete) {
    incomplete.push("해외주식");
    evidence.push(evidenceFor(input, "portfolioSnapshot.overseasStock.complete"));
  }
  if (!snapshot.cash.complete) {
    incomplete.push("현금");
    evidence.push(evidenceFor(input, "portfolioSnapshot.cash.complete"));
  }

  const areaNote = incomplete.length > 0 ? ` — 누락 가능 영역: ${incomplete.join(", ")}` : "";

  return {
    sectionId: "DATA_WARNING",
    isHold: false,
    content: `데이터 완전성 ${snapshot.dataCompleteness}${areaNote}.`,
    evidence,
  };
}

function buildReviewQuestionSection(input: BriefingInput): RawBriefingSection {
  const candidates = input.candidateEvaluations
    .map((candidate, index) => ({ candidate, index }))
    .filter(({ candidate }) => candidate.overallStatus === "CANDIDATE");

  if (candidates.length === 0) {
    return {
      sectionId: "REVIEW_QUESTION",
      isHold: false,
      content: "이번 평가에서 사용자 검토가 필요한 리밸런싱 후보 없음.",
      evidence: [evidenceFor(input, "candidateEvaluations.length")],
    };
  }

  const symbols = candidates.map(({ candidate }) => candidate.symbol).join(", ");

  return {
    sectionId: "REVIEW_QUESTION",
    isHold: false,
    content: `CANDIDATE 상태인 ${candidates.length}개 후보(${symbols})의 목표 비중과 주문 여부를 검토해 주세요.`,
    evidence: candidates.flatMap(({ index }) => [
      evidenceFor(input, `candidateEvaluations.${index}.symbol`),
      evidenceFor(input, `candidateEvaluations.${index}.overallStatus`),
    ]),
  };
}

export function generateTemplateBriefing(input: BriefingInput): RawBriefingOutput {
  return {
    sections: [
      buildMarketSummarySection(),
      buildPortfolioInterpretationSection(input),
      ...buildCandidateRationaleSections(input),
      buildRiskWarningSection(input),
      buildDataWarningSection(input),
      buildReviewQuestionSection(input),
    ],
  };
}
