/**
 * 임시 인메모리 포트폴리오 가치 이력 저장소. audit-log/order-orchestrator의 store.ts와
 * 동일한 이유·관례로 인메모리다 — 영속 저장소는 별도 결정 사항이다(docs/01 NFR-02).
 * 프로세스 재시작 시 전부 사라진다 — 즉 MDD는 재시작 이후 관측치가 2개 쌓이기 전까지
 * null이다(계산 정책이 요구하는 정직한 동작이지 버그가 아니다).
 */
import type { PortfolioValueObservation } from "@/domain/portfolio/calculate-max-drawdown";

let observations: PortfolioValueObservation[] = [];

export function appendPortfolioValueObservation(observation: PortfolioValueObservation): void {
  observations.push(observation);
}

export function getPortfolioValueHistory(lookbackDays: number): readonly PortfolioValueObservation[] {
  const cutoff = Date.now() - lookbackDays * 86_400_000;
  return observations.filter((observation) => new Date(observation.observedAt).getTime() >= cutoff);
}

/** 테스트 전용 — 모듈 전역 상태를 초기화한다. */
export function resetPortfolioHistoryForTests(): void {
  observations = [];
}
