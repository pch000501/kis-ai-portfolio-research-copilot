import { describe, expect, it } from "vitest";
import { buildBriefingInput } from "@/domain/ai-copilot/briefing-input";
import { createBriefing } from "@/domain/ai-copilot/create-briefing";
import { generateTemplateBriefing, TEMPLATE_GENERATOR_VERSION } from "@/domain/ai-copilot/generate-template-briefing";
import {
  recordAiBriefing,
  recordApproval,
  recordCalculation,
  recordPreflight,
  recordRuleEvaluation,
} from "@/domain/audit-log/record-helpers";
import { decideApproval } from "@/domain/order-orchestrator/approve";
import { evaluatePreflight } from "@/domain/order-orchestrator/preflight";
import { createProposal } from "@/domain/order-orchestrator/propose";
import { evaluateCandidate } from "@/domain/rule-engine/evaluate-candidate";
import { candidateEvaluation, completeSnapshot } from "../ai-copilot/fixtures";

const T = "2026-08-07T00:00:00.000Z";

describe("record-helpers — 실제 이전 단계 산출물과 연동", () => {
  it("recordCalculation: PortfolioSnapshot을 요약해 기록한다", () => {
    const event = recordCalculation({
      eventId: "evt-1",
      correlationId: "corr-1",
      occurredAt: T,
      snapshot: completeSnapshot(),
    });
    expect(event.eventType).toBe("CALCULATION");
    expect(event.summary).toContain("10000000원");
    expect(event.summary).toContain("COMPLETE");
  });

  it("recordRuleEvaluation: evaluateCandidate()의 실제 RuleEvaluation을 기록한다", () => {
    const result = evaluateCandidate({
      internalMarket: "KR_EQUITY",
      symbol: "005930",
      currentWeight: 0.4,
      targetWeight: 0.3,
      estimatedOrderAmountKRW: 500_000,
      estimatedOrderQuantity: 10,
      totalMarketValueKRW: 10_000_000,
      changeRate: 1.0,
      dailyBars: [],
      maxDrawdownPct: null,
      evaluatedAt: T,
    });

    const event = recordRuleEvaluation({
      eventId: "evt-2",
      correlationId: "corr-1",
      occurredAt: T,
      evaluation: result.evaluations[0],
    });

    expect(event.eventType).toBe("RULE_EVAL");
    expect(event.relatedVersions).toEqual({ ruleId: "RULE-WEIGHT-DEVIATION", ruleVersion: "0.1-hypothesis" });
    expect(event.summary).toContain("005930");
  });

  it("recordApproval: Order Orchestrator의 실제 Approval을 기록한다", () => {
    const proposal = createProposal({
      proposalId: "prop-1",
      evaluationId: "eval-1",
      internalMarket: "KR_EQUITY",
      symbol: "005930",
      side: "BUY",
      orderType: "MARKET",
      quantity: 10,
      estimatedAmount: 500_000,
      postOrderWeight: 0.35,
      blockingConditions: [],
      createdAt: T,
    });
    const { approval } = decideApproval(proposal, {
      approvalId: "appr-1",
      decision: "APPROVED",
      approvedBy: "user-1",
      decidedAt: T,
    });

    const event = recordApproval({ eventId: "evt-3", correlationId: "corr-1", occurredAt: T, approval });
    expect(event.eventType).toBe("APPROVAL");
    expect(event.summary).toContain("APPROVED");
  });

  it("recordPreflight: 실제 PreflightSnapshot(실패 케이스)을 기록한다", () => {
    const proposal = createProposal({
      proposalId: "prop-1",
      evaluationId: "eval-1",
      internalMarket: "KR_EQUITY",
      symbol: "005930",
      side: "BUY",
      orderType: "MARKET",
      quantity: 10,
      estimatedAmount: 500_000,
      postOrderWeight: 0.35,
      blockingConditions: [],
      createdAt: T,
    });
    const snapshot = evaluatePreflight({
      preflightSnapshotId: "pf-1",
      proposal,
      currency: "KRW",
      price: { value: 100, dataStatus: "OK" },
      fxRate: null,
      withdrawableDeposit: { value: 0, dataStatus: "OK" },
      sellableQuantity: null,
      pendingOrderCount: 0,
      marketStatus: "OPEN",
      ruleReevaluationStatus: "CANDIDATE",
      checkedAt: T,
    });

    const event = recordPreflight({ eventId: "evt-4", correlationId: "corr-1", occurredAt: T, snapshot });
    expect(event.eventType).toBe("PREFLIGHT");
    expect(event.summary).toContain("INSUFFICIENT_DEPOSIT");
  });

  it("recordAiBriefing: 실제 AIBriefing을 기록하고 correlationId는 briefing에서 가져온다", () => {
    const input = buildBriefingInput("corr-9", completeSnapshot(), [candidateEvaluation("005930", "CANDIDATE")]);
    const briefing = createBriefing({
      briefingId: "briefing-1",
      modelVersion: TEMPLATE_GENERATOR_VERSION,
      promptVersion: TEMPLATE_GENERATOR_VERSION,
      input,
      raw: generateTemplateBriefing(input),
      generatedAt: T,
    });

    const event = recordAiBriefing({ eventId: "evt-5", occurredAt: T, briefing });
    expect(event.correlationId).toBe("corr-9");
    expect(event.actor).toBe("AI");
    expect(event.summary).toContain("VALID");
  });
});
