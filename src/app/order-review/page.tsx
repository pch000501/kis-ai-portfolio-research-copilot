import { headers } from "next/headers";
import OrderReviewClient, { type OrderProposalView } from "./order-review-client";

/** 인메모리 저장소를 읽는다 — 캐시 대상이 아니다. */
export const dynamic = "force-dynamic";

/**
 * page.tsx(Home)와 동일한 이유로 API 라우트를 fetch로만 호출한다(docs/07 §3.1 토큰 캐시
 * 모듈 중복 교훈 참고) — 초기 목록만 서버에서 미리 가져오고, 이후 상호작용(평가·승인·거절)은
 * 브라우저에서 직접 fetch한다(진짜 HTTP 왕복이라 모듈 중복 위험이 없다).
 */
async function fetchInitialProposals(): Promise<OrderProposalView[]> {
  const headerList = await headers();
  const host = headerList.get("host") ?? "localhost:3000";
  const protocol = host.startsWith("localhost") || host.startsWith("127.0.0.1") ? "http" : "https";

  const res = await fetch(`${protocol}://${host}/api/order-proposals`, { cache: "no-store" });
  if (!res.ok) return [];
  const body = await res.json();
  return (body?.proposals as OrderProposalView[] | undefined) ?? [];
}

export default async function OrderReviewPage() {
  const initialProposals = await fetchInitialProposals();
  return <OrderReviewClient initialProposals={initialProposals} />;
}
