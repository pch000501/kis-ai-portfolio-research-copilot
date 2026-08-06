# 조회 전용 PoC 스크립트

관련 문서: `docs/06-조회전용-PoC-계획.md`, `DECISIONS.md` D-008

## 성격

- 이 디렉터리는 **PoC 전용**이며 애플리케이션 코드가 아니다. `src/*`에 편입하지 않는다.
- 조회(잔고, 현재가 등)만 수행하며 주문 관련 엔드포인트는 호출하지 않는다.
- 실행 결과는 `docs/06-조회전용-PoC-계획.md` 11장 형식으로 요약해 문서에 반영한다.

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
```

## 안전장치

- `environment_guard()`가 `TRADING_ENVIRONMENT=virtual`, 모의(`vts`) 도메인, 실전 관련 변수 부재를 확인한 뒤에만 호출을 진행한다 (`FR-10`).
- 인증정보, 접근토큰 원문, 전체 계좌번호는 출력하지 않는다. 계좌번호는 마스킹 처리한다.
- 실행 종료 시(`finally` 블록) 발급된 접근토큰을 폐기 API로 폐기한다.
- 자동 재시도를 하지 않는다. 실패 시 오류를 그대로 출력하고 종료한다.
