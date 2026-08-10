/**
 * 국내 장운영시간 판단 (가설, `HYPOTHESIS`). docs/09 §6.1 "모의 환경 시장 상태(휴장) 판단
 * 대안" 3가지 후보 중 미선택 상태의 임시 채움 — 평일 09:00~15:30 KST 여부만 본다.
 *
 * 공휴일 테이블은 포함하지 않는다(알려진 한계) — 공휴일에도 이 함수는 OPEN을 반환할 수
 * 있다. 다만 이 값은 Preflight의 여러 검사 중 하나일 뿐이고, 실제 주문 제출 API 자체가
 * 장운영 여부를 최종 판정한다(휴장일이면 `msg_cd=40580000 "장종료"`로 거부됨 — 2026-08-07
 * PoC로 확인) — 그래서 이 휴리스틱이 틀려도 잘못된 주문이 실제로 나가지는 않는다.
 */
export function determineKrxMarketStatus(now: Date): "OPEN" | "CLOSED" {
  const kstFormatter = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Seoul",
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
  const parts = kstFormatter.formatToParts(now);
  const weekday = parts.find((p) => p.type === "weekday")?.value ?? "";
  const hour = Number(parts.find((p) => p.type === "hour")?.value ?? "0");
  const minute = Number(parts.find((p) => p.type === "minute")?.value ?? "0");

  if (weekday === "Sat" || weekday === "Sun") return "CLOSED";

  const minutesSinceMidnight = hour * 60 + minute;
  const OPEN_AT = 9 * 60;
  const CLOSE_AT = 15 * 60 + 30;
  return minutesSinceMidnight >= OPEN_AT && minutesSinceMidnight < CLOSE_AT ? "OPEN" : "CLOSED";
}
