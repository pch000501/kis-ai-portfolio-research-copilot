/**
 * FR-11 Rate Limiter.
 * PoC 실측(docs/06 16장): 0.3초 간격 실패, 1.1초 간격 성공. 정확한 한도가
 * 여전히 미확정이므로 실측치보다 보수적인 간격을 기본값으로 둔다.
 * 무한 재시도는 하지 않는다 — 호출 실패는 그대로 상위로 전파한다.
 */
const MIN_INTERVAL_MS = 1200;

let nextAvailableAt = 0;
/** 동시 호출이 겹칠 때 순서를 보장하기 위한 체인. */
let queueTail: Promise<void> = Promise.resolve();

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** 프로세스 전역에서 KIS 호출 간 최소 간격을 강제한다. */
export function throttleKisCall<T>(fn: () => Promise<T>): Promise<T> {
  const run = queueTail.then(async () => {
    const wait = Math.max(0, nextAvailableAt - Date.now());
    if (wait > 0) await sleep(wait);
    nextAvailableAt = Date.now() + MIN_INTERVAL_MS;
  });
  queueTail = run.catch(() => undefined);
  return run.then(fn);
}
