import type { AIBriefing } from "@/types/ai-briefing";
import type { AuditEvent } from "@/types/audit";
import type { Approval, PreflightSnapshot } from "@/types/order";
import type { PortfolioSnapshot } from "@/types/portfolio";
import type { RuleEvaluation } from "@/types/rule-engine";
import { createAuditEvent } from "./create-event";

export interface RecordQueryInput {
  eventId: string;
  correlationId: string;
  occurredAt: string;
  /** 예: TR_ID 또는 조회 대상을 나타내는 짧은 식별자. */
  source: string;
  relatedEntityId: string;
  summary: string;
}

export function recordQuery(input: RecordQueryInput): AuditEvent {
  return createAuditEvent({
    eventId: input.eventId,
    correlationId: input.correlationId,
    eventType: "QUERY",
    actor: "SYSTEM",
    occurredAt: input.occurredAt,
    relatedEntityType: "MarketData",
    relatedEntityId: input.relatedEntityId,
    relatedVersions: { source: input.source },
    summary: input.summary,
  });
}

export interface RecordCalculationInput {
  eventId: string;
  correlationId: string;
  occurredAt: string;
  snapshot: PortfolioSnapshot;
}

/** PortfolioSnapshot에는 아직 별도 id 필드가 없어 calculatedAt을 참조 식별자로 쓴다. */
export function recordCalculation(input: RecordCalculationInput): AuditEvent {
  const { snapshot } = input;
  return createAuditEvent({
    eventId: input.eventId,
    correlationId: input.correlationId,
    eventType: "CALCULATION",
    actor: "SYSTEM",
    occurredAt: input.occurredAt,
    relatedEntityType: "PortfolioSnapshot",
    relatedEntityId: snapshot.calculatedAt,
    summary: `총 평가금액 ${snapshot.totalMarketValueKRW}원, 완전성 ${snapshot.dataCompleteness}`,
  });
}

export interface RecordRuleEvaluationInput {
  eventId: string;
  correlationId: string;
  occurredAt: string;
  evaluation: RuleEvaluation;
}

export function recordRuleEvaluation(input: RecordRuleEvaluationInput): AuditEvent {
  const { evaluation } = input;
  return createAuditEvent({
    eventId: input.eventId,
    correlationId: input.correlationId,
    eventType: "RULE_EVAL",
    actor: "SYSTEM",
    occurredAt: input.occurredAt,
    relatedEntityType: "RuleEvaluation",
    relatedEntityId: evaluation.evaluationId,
    relatedVersions: { ruleId: evaluation.ruleId, ruleVersion: evaluation.ruleVersion },
    summary: `${evaluation.internalMarket}/${evaluation.symbol} ${evaluation.ruleId} → ${evaluation.resultStatus}`,
  });
}

export interface RecordAiBriefingInput {
  eventId: string;
  occurredAt: string;
  briefing: AIBriefing;
}

/** correlationId는 briefing 자신이 이미 갖고 있으므로 별도로 받지 않는다. */
export function recordAiBriefing(input: RecordAiBriefingInput): AuditEvent {
  const { briefing } = input;
  return createAuditEvent({
    eventId: input.eventId,
    correlationId: briefing.correlationId,
    eventType: "AI_BRIEFING",
    actor: "AI",
    occurredAt: input.occurredAt,
    relatedEntityType: "AIBriefing",
    relatedEntityId: briefing.briefingId,
    relatedVersions: { modelVersion: briefing.modelVersion, promptVersion: briefing.promptVersion },
    summary: `검증 상태 ${briefing.validationStatus}, 섹션 ${briefing.sections.length}개`,
  });
}

export interface RecordApprovalInput {
  eventId: string;
  correlationId: string;
  occurredAt: string;
  approval: Approval;
}

export function recordApproval(input: RecordApprovalInput): AuditEvent {
  const { approval } = input;
  return createAuditEvent({
    eventId: input.eventId,
    correlationId: input.correlationId,
    eventType: "APPROVAL",
    actor: "USER",
    occurredAt: input.occurredAt,
    relatedEntityType: "OrderProposal",
    relatedEntityId: approval.proposalId,
    relatedVersions: { proposalVersion: String(approval.proposalVersion) },
    summary: `${approval.approvedBy} → ${approval.decision} (v${approval.proposalVersion})`,
  });
}

export interface RecordPreflightInput {
  eventId: string;
  correlationId: string;
  occurredAt: string;
  snapshot: PreflightSnapshot;
}

export function recordPreflight(input: RecordPreflightInput): AuditEvent {
  const { snapshot } = input;
  return createAuditEvent({
    eventId: input.eventId,
    correlationId: input.correlationId,
    eventType: "PREFLIGHT",
    actor: "SYSTEM",
    occurredAt: input.occurredAt,
    relatedEntityType: "OrderProposal",
    relatedEntityId: snapshot.proposalId,
    relatedVersions: { proposalVersion: String(snapshot.proposalVersion) },
    summary: snapshot.allPassed ? "재검사 통과" : `재검사 실패: ${snapshot.failureReasons.join(", ")}`,
  });
}

export interface RecordOrderInput {
  eventId: string;
  correlationId: string;
  occurredAt: string;
  /** "OrderProposal"(생성/승인/거절) 또는 "OrderExecution"(제출 이후, 아직 미구현). */
  relatedEntityType: string;
  relatedEntityId: string;
  summary: string;
  relatedVersions?: Readonly<Record<string, string>>;
}

/** 주문안 생성부터 (향후) 실제 제출까지 주문 생애주기 전반을 기록하는 헬퍼(docs/08 §7.2 eventType=ORDER). */
export function recordOrder(input: RecordOrderInput): AuditEvent {
  return createAuditEvent({
    eventId: input.eventId,
    correlationId: input.correlationId,
    eventType: "ORDER",
    actor: "SYSTEM",
    occurredAt: input.occurredAt,
    relatedEntityType: input.relatedEntityType,
    relatedEntityId: input.relatedEntityId,
    relatedVersions: input.relatedVersions,
    summary: input.summary,
  });
}

export interface RecordErrorInput {
  eventId: string;
  correlationId: string;
  occurredAt: string;
  relatedEntityType: string;
  relatedEntityId: string;
  summary: string;
}

export function recordError(input: RecordErrorInput): AuditEvent {
  return createAuditEvent({
    eventId: input.eventId,
    correlationId: input.correlationId,
    eventType: "ERROR",
    actor: "SYSTEM",
    occurredAt: input.occurredAt,
    relatedEntityType: input.relatedEntityType,
    relatedEntityId: input.relatedEntityId,
    summary: input.summary,
  });
}
