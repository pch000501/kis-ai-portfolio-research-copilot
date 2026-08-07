/**
 * BriefingInput 안의 값을 dot-path로 조회한다(예: "portfolioSnapshot.cashWeight",
 * "candidateEvaluations.0.symbol"). 경로가 존재하지 않으면 undefined를 반환한다 —
 * 실제 null 값(데이터 자체는 있지만 값이 없음)과 명확히 구분하기 위함이다.
 */
export function getByPath(source: unknown, path: string): unknown {
  return path.split(".").reduce<unknown>((acc, segment) => {
    if (acc === null || typeof acc !== "object") return undefined;
    return (acc as Record<string, unknown>)[segment];
  }, source);
}
