# PoC 스크립트

관련 문서: `docs/06-조회전용-PoC-계획.md`, `docs/09-API연동명세서.md`, `DECISIONS.md` D-008

## 성격

- 이 디렉터리는 **PoC 전용**이며 애플리케이션 코드가 아니다. `src/*`에 편입하지 않는다.
- `kis_poc.py`, `kis_poc_p1.py`는 조회(잔고, 현재가 등)만 수행하며 주문 관련 엔드포인트는 호출하지 않는다.
- `kis_poc_p2_order.py`는 예외적으로 **실제로 모의투자 계좌에 매수 주문을 접수한다**(P2, 2026-08-07 사용자 승인). 아래 "P2 주문 스크립트 추가 안전장치" 참조.
- 실행 결과는 `docs/06-조회전용-PoC-계획.md` 11장(P0/P1) 또는 `docs/09` 3장(P2)에 요약해 문서에 반영한다.

## 준비

1. 저장소 루트의 `.env`에 아래 값을 **직접 편집기에서** 채운다 (채팅으로 값을 공유하지 않는다).
   - `KIS_VIRTUAL_APP_KEY`
   - `KIS_VIRTUAL_APP_SECRET`
   - `KIS_VIRTUAL_ACCOUNT_ID` — 숫자 10자리 (앞 8자리 종합계좌번호 + 뒤 2자리 상품코드, 예: `1234567801`)
   - `KIS_VIRTUAL_API_BASE_URL` — 모의투자(vts) 도메인
2. 가상환경은 이미 `scripts/poc/.venv`에 구성되어 있고 `requests`가 설치되어 있다.

## 실행

```bash
scripts/poc/.venv/bin/python scripts/poc/kis_poc.py [종목코드(기본값 005930)]
scripts/poc/.venv/bin/python scripts/poc/kis_poc_p1.py
scripts/poc/.venv/bin/python scripts/poc/kis_poc_p2_order.py [종목코드(기본값 005930)] [수량(기본값 1)]
```

## 안전장치

- `environment_guard()`가 `TRADING_ENVIRONMENT=virtual`, 모의(`vts`) 도메인, 실전 관련 변수 부재를 확인한 뒤에만 호출을 진행한다 (`FR-10`).
- 인증정보, 접근토큰 원문, 전체 계좌번호는 출력하지 않는다. 계좌번호는 마스킹 처리한다.
- 실행 종료 시(`finally` 블록) 발급된 접근토큰을 폐기 API로 폐기한다.
- 자동 재시도를 하지 않는다. 실패 시 오류를 그대로 출력하고 종료한다.

## P2 주문 스크립트(`kis_poc_p2_order.py`) 추가 안전장치

- 수량 상한 1주, 예상금액 상한 2,000,000원을 코드에 하드코딩(`HARD_MAX_QTY`, `HARD_MAX_NOTIONAL_KRW`) — 상수를 의도적으로 바꾸지 않는 한 초과 주문은 실행 전에 중단된다.
- 실행 중 정확한 확인 문구(`CONFIRM_PHRASE`)를 대화형으로 입력해야만 실제 주문 호출이 나간다. Enter만으로는 통과되지 않는다.
- 매수(`ORD_DVSN=00` 지정가)만 다루며 매도·정정취소는 범위 밖이다.
- 해시키 발급(`/uapi/hashkey`) 직후 주문 호출까지 최소 1.2초 대기 — 연속 호출 시 `EGW00201`(초당거래건수초과) 재현됨.
- 주문 접수 시도 후 잔고조회로 사후 확인을 자동 수행한다.
