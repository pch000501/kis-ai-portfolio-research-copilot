# KIS Open API 및 Trading MCP 조사 결과

| 항목 | 내용 |
|---|---|
| 문서 상태 | 검토 필요 (P0·P1·MCP 읽기전용 PoC는 실행 검증 완료, 나머지는 정적 조사 유지) |
| 버전 | 0.12 |
| 기준일 | 2026-08-07 |
| 검증 수준 | 공식 자료 정적 조사 + `docs/06` P0 실제 호출 결과 반영 (2026-08-07) |

> 이 문서의 `CONFIRMED`는 공식 자료에서 인터페이스와 모의투자 분기를 확인했다는 뜻이다. 실제 모의계좌 동작은 PoC 전까지 확정하지 않는다.

## 1. 핵심 결론

### 공식 자료로 확인한 사실

- KIS Open API는 REST 토큰과 WebSocket 접속키 방식을 제공한다.
- 공식 샘플은 실전 `prod`와 모의 `vps` 설정, 실전·모의 App Key와 계좌를 분리한다.
- 주식계좌 입력은 종합계좌번호 8자리와 상품코드 2자리로 분리된다.
- 국내·해외 현재가·일봉·잔고·주문 가능·주문·정정취소·체결·미체결에 대응하는 공식 API와 샘플이 존재한다.
- 계좌·주문 API는 환경별 `TR_ID`가 다른 사례가 있고, 시세 API는 같은 `TR_ID`를 공유하는 사례가 있다.
- 공식 KIS Trading MCP가 제공되며 README 기준 국내주식 74개, 해외주식 34개를 포함한 166개 API를 노출한다.
- Trading MCP는 Docker+SSE를 권장하고 stdio도 지원하며, 실전·모의 인증정보를 모두 설정할 수 있다.
- Trading MCP는 GitHub에서 API 코드를 동적으로 다운로드해 실행하는 구조다.

### 공식 자료에서 확인하지 못한 사항

- MCP 자체의 사용자 승인 workflow, 주문안 버전, 승인 유효성 검사
- 프로젝트 수준 멱등성 키와 중복 주문 차단
- 주문 직전 가격·환율·잔고·미체결 전체 재검사 orchestration
- KIS 단일 API만으로 일관된 기준 시각의 KRW 환율을 확보할 수 있는지
- 현재 계정에 적용될 정확한 초당·분당 호출 수치
- 모의투자의 거래소별 주문·정정·체결 동작 차이

### PM 권고

MVP 핵심 경로는 KIS Open API를 직접 감싸는 읽기 전용 Adapter부터 시작한다. Trading MCP는 1차적으로 API 탐색과 제한된 읽기 전용 PoC에 사용하고, 주문 Tool은 프로젝트 애플리케이션에 연결하지 않는다. 사용자 승인·재검사·멱등성·감사로그는 프로젝트가 소유해야 한다.

## 2. 공식 출처

- [KIS Developers](https://apiportal.koreainvestment.com/)
- [KIS API 서비스 카탈로그](https://apiportal.koreainvestment.com/apiservice-summary)
- [KIS Open API 공식 GitHub](https://github.com/koreainvestment/open-trading-api)
- [공식 MCP 개요](https://github.com/koreainvestment/open-trading-api/blob/main/MCP/README.MD)
- [KIS Trading MCP README](https://github.com/koreainvestment/open-trading-api/tree/main/MCP/Kis%20Trading%20MCP)
- [KIS Trading MCP server.py](https://github.com/koreainvestment/open-trading-api/blob/main/MCP/Kis%20Trading%20MCP/server.py)
- [국내주식 공식 샘플](https://github.com/koreainvestment/open-trading-api/tree/main/examples_llm/domestic_stock)
- [해외주식 공식 샘플](https://github.com/koreainvestment/open-trading-api/tree/main/examples_llm/overseas_stock)

## 3. 모의투자 공통 환경

### 3.1 환경 분리

| 항목 | 조사 결과 | 상태 |
|---|---|---|
| 인증정보 | 공식 샘플이 실전·모의 App Key/Secret을 별도로 설정 | `CONFIRMED` |
| 계좌 | 실전 주식계좌와 모의 주식계좌를 별도 설정 | `CONFIRMED` |
| 환경 선택 | 공식 샘플에서 `prod`/`vps`, 기능 샘플에서 `real`/`demo` 사용 | `CONFIRMED` |
| REST Domain | 실전과 모의 Domain 항목이 포털 명세에 별도 존재 | `DOCUMENTED` |
| WebSocket | REST 토큰과 별개로 접속키 발급 | `DOCUMENTED` |
| 환경 강제 | 샘플은 런타임 인자로 실전·모의를 선택 | `POC_REQUIRED` |

프로젝트는 실전 인증 변수 자체를 애플리케이션 설정에 두지 않는 방향이 적절하다. `environment=virtual` 같은 단일 값만 믿지 말고 Domain allowlist, 모의 `TR_ID` allowlist, 실전 인증 변수 부재를 함께 검사해야 한다.

### 3.2 계좌 구조

공식 샘플은 `CANO`에 계좌번호 앞 8자리, `ACNT_PRDT_CD`에 뒤 2자리 상품코드를 전달한다. 공식 루트 README는 `01`을 종합계좌 예로 설명한다. 실제 값을 문서·로그에 기록하지 않고 두 요소를 별도 필드로 관리해야 한다.

국내와 해외 공식 잔고 샘플 모두 같은 두 필드를 받지만, 같은 모의계좌가 모든 해외 기능에서 동일하게 동작하는지는 PoC가 필요하다.

### 3.3 토큰과 호출 제한

- 접근토큰 발급과 폐기 API가 공식 카탈로그에 있다.
- 공식 README는 토큰 재발급을 1분당 1회로 안내한다.
- 공식 README는 모의 REST 호출 제한이 실전보다 낮다고 경고한다.
- 포털에는 2026-03-20 신규 고객 초당 호출 제한 공지가 있다.

정확한 일반 API 호출 수치는 고객·시점·환경에 따라 달라질 가능성이 있어 미확정으로 둔다. PoC 전에 최신 공지와 실제 계정 정책을 확인하고 중앙 rate limiter, 토큰 단일 발급, 캐시와 백오프를 설계해야 한다.

## 4. 국내주식 API

| 요구 기능 | 공식 API·샘플 | 경로 또는 근거 | 모의지원 판단 | 상태 |
|---|---|---|---|---|
| 현재가 | `inquire_price` | `/uapi/domestic-stock/v1/quotations/inquire-price` 계열 | 모의 도메인 실제 호출 성공(2026-08-07, `docs/06` P0), `TR_ID FHKST01010100` | `CONFIRMED` |
| 일봉 | `inquire_daily_itemchartprice` | `/uapi/domestic-stock/v1/quotations/inquire-daily-itemchartprice` | `real`·`demo` 모두 `FHKST03010100` | `CONFIRMED` |
| 거래량 | 현재가·일봉 필드, `inquire_daily_trade_volume` | 공식 샘플 존재 | 응답 필드 PoC 필요 | `DOCUMENTED` |
| 잔고 | `inquire_balance` | `/uapi/domestic-stock/v1/trading/inquire-balance` | 모의 `VTTC8434R` | `CONFIRMED` |
| 주문 가능 | `inquire_psbl_order` | 공식 샘플·포털의 매수가능조회 | 모의 `VTTC8908R`, 2026-08-08 PoC 성공(`docs/06` 18장) | `CONFIRMED` |
| 매도 가능 | `inquire_psbl_sell` | 공식 샘플·포털 | 공식 샘플에 모의 `TR_ID` 분기 없음. 2026-08-08 PoC에서 실전 `TR_ID`(`TTTC8408R`)로 호출 시 `EGW02006 "모의투자 TR 이 아닙니다"` 응답 확인 | `NOT_SUPPORTED` (모의) |
| 매수 | `order_cash` 계열 | 포털의 주식주문(현금) | 모의 매수 `VTTC0802U`, 2026-08-10 장중 PoC로 실제 접수·체결 확인(`ODNO=0000021894`, `docs/09` 3장). 지정가 호가단위(tick size) 미준수 시 거부됨을 실증하고 반올림 로직 추가 | `CONFIRMED` |
| 매도 | `order_cash` 계열 | 포털의 주식주문(현금) | 모의 매도 `VTTC0801U`, 2026-08-10 장중 PoC로 실제 접수 확인(`ODNO=0000025892`, `docs/09` 3장) | `CONFIRMED` |
| 정정·취소 | `order_rvsecncl` | `/uapi/domestic-stock/v1/trading/order-rvsecncl` | 모의 분기 존재 여부 PoC 전 재확인 | `SAMPLE_ONLY` |
| 체결 | `inquire_daily_ccld` | 주식일별주문체결조회 | 모의지원 세부 재확인 | `DOCUMENTED` |
| 미체결 | `inquire_psbl_rvsecncl` | 주식정정취소가능주문조회 | 미체결 대용 가능성 PoC 필요 | `DOCUMENTED` |
| 휴장 | `chk_holiday` | 공식 샘플 존재 | 2026-08-08 PoC에서 `EGW02006 "모의투자 TR 이 아닙니다"` 확인 — **모의투자 도메인 자체가 미지원.** 공식 문서는 "원장서비스 연관, 1일 1회 호출 권장"이라고도 명시(`docs/06` 18장) | `NOT_SUPPORTED` (모의) |
| 장 운영 상태 | WebSocket 장운영정보 | KRX·통합·NXT 항목 존재 | REST-only MVP 대안 필요 | `DOCUMENTED` |

### 국내주식 제약

- 공식 잔고 샘플은 실전 50건, 모의 20건 이후 연속조회를 안내한다.
- 수량 0 잔고가 당일 전량매도 후 D-2까지 남을 수 있다고 안내한다. `quantity=0`을 오류나 보유로 단정하면 안 된다.
- KRX, NXT, 통합시장과 시간외 구분이 존재한다. MVP 시장 범위를 먼저 좁혀야 한다.
- 일봉 한 호출 최대 100건이라는 공식 샘플 설명이 있어 20거래일 평균 거래량 계산에는 충분할 가능성이 높지만 PoC가 필요하다.

## 5. 해외주식 API

| 요구 기능 | 공식 API·샘플 | 경로 또는 근거 | 모의지원 판단 | 상태 |
|---|---|---|---|---|
| 현재가 | `price` | `/uapi/overseas-price/v1/quotations/price` | 공통 `HHDFS00000300` | `CONFIRMED` |
| 일봉 | `inquire_daily_chartprice` | `/uapi/overseas-price/v1/quotations/inquire-daily-chartprice` | 공통 `FHKST03030100`, 모의 실제 호출 성공(2026-08-07). **단, 공식 예제 주석 기준 다우30/나스닥100/S&P500 구성종목만 지원, 그 외 종목은 별도 API(해외주식기간별시세) 필요** | `CONFIRMED` (종목 범위 조건부) |
| 거래량 | 현재가·일봉 응답 및 거래량 순위 API | 공식 샘플 존재 | 핵심 필드 PoC 필요 | `DOCUMENTED` |
| 잔고 | `inquire_balance` | `/uapi/overseas-stock/v1/trading/inquire-balance` | 모의 `VTTS3012R` | `CONFIRMED` |
| 주문 가능 | `inquire_psamount` | 해외주식 매수가능금액조회 | 모의 `VTTS3007R`, 2026-08-08 PoC 성공. **응답의 `exrt` 필드(환율)가 `VTRP6504R`의 `frst_bltn_exrt`와 동일 값(1418.80)으로 교차 검증됨** (`docs/06` 18장, `docs/08` 3.4) | `CONFIRMED` |
| 매수·매도 | `order` | 해외주식 주문 | 모의 시 실전 `TR_ID`의 선두를 `V`로 전환 | `CONFIRMED` |
| 정정·취소 | `order_rvsecncl` | 해외주식 정정취소주문 | 모의 `VTTT1004U` | `CONFIRMED` |
| 미체결 | `inquire_nccs` | 해외주식 미체결내역 | 모의 세부 `TR_ID` 재확인 | `SAMPLE_ONLY` |
| 체결 | `inquire_ccnl` | 해외주식 주문체결내역 | 모의 세부 `TR_ID` 재확인 | `SAMPLE_ONLY` |
| 결제기준 잔고 | `inquire_paymt_stdr_balance` | 공식 샘플 존재 | Morning Brief 필요성 검토 | `DOCUMENTED` |
| 현재 잔고 | `inquire_present_balance` | 공식 샘플 존재 | 모의 `TR_ID VTRP6504R` 실제 호출 성공(2026-08-07). 통화별 환율 필드(`frst_bltn_exrt`) 확인 — 5.2절 참조 | `CONFIRMED` |
| 휴장 | `countries_holiday` | 공식 샘플 존재 | 2026-08-08 PoC에서 `EGW02006` 확인 — 국내와 동일하게 **모의투자 도메인 미지원** (`docs/06` 18장) | `NOT_SUPPORTED` (모의) |

### 5.1 시장 코드

공식 샘플에는 시세용 축약 코드 예로 `NAS`, 주문·계좌용 거래소 코드 예로 `NYSE`가 나타난다. 동일 거래소라도 API마다 코드 체계가 다를 수 있으므로 다음을 분리해야 한다.

- 내부 표준 `market`
- 시세 요청 코드 `quoteExchangeCode`
- 주문·계좌 요청 코드 `tradingExchangeCode`
- 국가, 통화와 시간대

지원 거래소 전체 목록과 모의주문 가능 거래소는 공식 종목정보파일 및 PoC로 확정한다. MVP는 미국 시장 일부로 좁히는 안을 우선 검토한다.

### 5.2 환율과 KRW 환산

**(2026-08-07 갱신, `docs/06` P0 PoC 결과 반영)** 해외주식 체결기준현재잔고(`inquire_present_balance`, 모의 `TR_ID VTRP6504R`) 실제 호출 결과, `output2`에 통화별(`CNY/HKD/JPY/USD/VND`) `frst_bltn_exrt`(최초고시환율) 필드가 존재함을 확인했다. USD 값(1418.80)은 실제 환율 수준과 부합했다. 반면 일반 해외 잔고조회(`VTTS3012R`)에는 환율 필드가 없었다(보유 종목이 없어 관련 항목이 0으로 나온 영향일 가능성도 있어 실제 보유가 있는 상태에서 재확인 필요).

남은 불확실성:

- `frst_bltn_exrt`가 "최초 고시" 환율이라는 이름상, 장중 실시간 변동을 반영하는지, 하루 한 번만 갱신되는지는 미확인 (`FR-13 Data Freshness`와 직결).
- 응답에 이 환율 값의 조회·고시 기준 시각 필드가 없어, 클라이언트가 수신 시각(`retrievedAt`)을 직접 기록해야 함이 실증됨.
- 보유 종목이 있는 상태에서의 응답(현재는 빈 계좌로 테스트)도 재확인 필요.

권고 (기존 유지, 상태만 갱신):

- 원통화 가격·평가금액을 원본 사실로 보존한다.
- KRW 평가금액은 명시적 `FxRate` Domain을 거쳐 계산하며, 값의 출처를 `frst_bltn_exrt`(KIS)로 잠정 채택하되 실시간성 검증 전까지 `가설` 상태로 취급한다.
- 실시간성·갱신 주기는 P1 단계 또는 운영 설계 전 추가로 확인한다.
- 충족하지 못하면 별도 공식 환율 출처를 후속 결정으로 올린다.
- 환율 실패 시 해외 KRW 평가와 전체 리밸런싱을 중단한다는 원칙은 그대로 유지한다.

## 6. Trading MCP

### 6.1 공식성 및 설치

KIS Developers 포털에 MCP 소개와 Trading MCP 메뉴가 있고 공식 `koreainvestment/open-trading-api` 저장소에 소스가 있으므로 공식 제공으로 판단한다.

| 항목 | 결과 |
|---|---|
| 권장 방식 | Docker + SSE |
| 대안 | Python 3.11+ 및 `uv` 기반 stdio |
| HTTP 보호 | `MCP_ACCESS_TOKEN`을 통한 Bearer 또는 API Key 방식 |
| 환경 | 실전·모의 인증정보와 계좌정보를 모두 받을 수 있음 |
| API 실행 | GitHub에서 API 코드를 동적으로 다운로드한 뒤 임시 환경에서 실행 |
| 카테고리 | 국내·해외주식, 선물옵션, 채권, ETF/ETN, ELW, 인증 |

설치는 이번 단계에서 수행하지 않았다.

**(2026-08-07 갱신)** 공식 소스(`server.py`, `module/plugin/kis.py`, `Readme.md`, 커밋 `b093e42ba32d1df5f5ddad7a71cb715cbc800832` 기준)를 직접 읽어 두 가지를 추가로 확인했다.

- `module/plugin/kis.py`의 `setup_kis_config()`는 `KIS_APP_KEY`/`KIS_APP_SECRET`(실전)이 없어도 경고 로그만 남기고 `return False`나 `sys.exit` 없이 정상 진행한다. 즉 **모의(`KIS_PAPER_APP_KEY`/`SECRET`/`STOCK`) 값만으로 서버 기동이 가능하며, 실전 인증정보 보유가 코드상 강제되지 않는다.** 이는 프로젝트의 "실전 인증정보 미보유" 원칙과 충돌하지 않을 수 있음을 시사한다.
- 다만 stdio 방식(Docker 미사용)은 두 가지 잔여 리스크가 있다: (1) `setup_kis_config()`가 저장소 밖 `~/KIS/config/kis_devlp.yaml`(홈 디렉터리)에 설정 파일을 쓴다 — `docs/06`이 요구하는 "저장소 내부 격리" 원칙 밖의 유일한 지점이다. (2) 공식 README가 명시한 "동적 코드 실행: GitHub에서 실시간으로 API 코드를 다운로드하여 실행"은 MCP 서버 자체 커밋을 고정해도 개별 API 호출 시점마다 최신 코드를 새로 받아오는 구조로 보여, `NFR-05`의 버전 고정 요건을 완전히 충족시키기 어렵다.
- 최초 확인 시점(2026-08-07)에는 이 컴퓨터에 Docker가 설치되어 있지 않아 공식 권장 방식을 바로 쓸 수 없었고(`DECISIONS.md` D-009), 이후 사용자가 Docker를 설치해 같은 날 재개했다(`DECISIONS.md` D-010).

**(2026-08-07 갱신, D-010 — Docker 설치 후 읽기 전용 PoC 실행 완료)** 커밋 `b093e42`에 고정한 소스로 이미지를 빌드(`kis-trade-mcp:b093e42`)하고, 모의 자격증명만으로 `127.0.0.1:3000`에 컨테이너를 실행해 다음을 확인했다.

- **등록된 Tool은 8개**(`domestic_stock`, `domestic_futureoption`, `domestic_bond`, `overseas_stock`, `overseas_futureoption`, `elw`, `etfetn`, `auth`)뿐이며, README가 밝힌 166개 API는 각 Tool의 `api_type` 파라미터로 선택하는 구조다. 6.2절의 "범용 게이트웨이 계층" 해석이 실제 Tool 목록 조회로 확인됐다.
- Tool 설명에 `env_dv`(실전모의구분) 파라미터의 **기본값이 `'demo'`(모의)**라고 명시되어 있고, 계좌번호(`cano`/`acnt_prdt_cd`)는 서버가 자동 주입하므로 **호출자가 계좌를 지정할 수 없다.** 서버 측에 실전 키를 설정하지 않으면 구조적으로 모의투자만 가능하다.
- Docker 컨테이너 내부 설정 파일 경로는 `/root/KIS/config/kis_devlp.yaml`(컨테이너 내부)로, 호스트의 `~/KIS/config/`는 전혀 건드리지 않았다. D-009가 우려한 "저장소 밖 홈 디렉터리 오염" 리스크는 **Docker 격리로 해소됨을 실증**했다.
- 읽기 전용 Tool 1건(`domestic_stock` / `inquire_price`, 삼성전자)을 실제로 호출해 성공했고, 응답이 `scripts/poc/kis_poc.py`(직접 Adapter)로 조회한 결과와 일치함을 확인했다. 응답 메타데이터로 호출마다 임시 디렉터리에서 코드를 실행하고 정리하는 동작(`temp_dir`, `venv_used`, `cleanup_success`)도 확인했다 — "호출마다 GitHub에서 코드를 새로 받아 실행"하는 잔여 리스크 자체는 남아 있으나, 컨테이너 격리로 영향 범위가 제한된다.
- 주문 관련 `api_type`(`order_cash`, `order_rvsecncl` 등)은 호출하지 않았다. `DECISIONS.md` D-003(MCP 주문 Tool MVP 제외)은 그대로 유지한다.

상세 실행 로그와 표는 `docs/06-조회전용-PoC-계획.md` 17장 참조.

### 6.2 Tool 범위

`server.py`는 `DomesticStockTool`, `OverseasStockTool`, 기타 상품 Tool과 `AuthTool`을 등록한다. README는 국내주식 74개, 해외주식 34개를 포함해 총 166개 API를 명시한다.

이 구조는 API별 MCP Tool이 고정된 비즈니스 workflow를 제공한다기보다 API 검색·상세 확인·동적 실행을 제공하는 범용 계층으로 해석하는 것이 안전하다. 실제 Tool 이름과 schema 전체 목록은 설치 없는 추가 소스 감사 또는 PoC로 확정해야 한다.

### 6.3 프로젝트 안전 원칙과의 차이

| 프로젝트 요구 | MCP 공식 자료 확인 결과 | 판단 |
|---|---|---|
| 모의투자만 허용 | 실전·모의 모두 지원 | 프로젝트 외부 가드 필수 |
| 사용자 명시적 승인 | 내장 승인 workflow 근거 없음 | 프로젝트가 소유 |
| 실행 직전 전체 재검사 | 개별 API 실행 중심 | 프로젝트가 orchestration |
| 멱등성 키 | 근거 없음 | 프로젝트가 소유 |
| 감사로그 | 일반 서버 로그 안내만 확인 | 별도 Domain 감사로그 필요 |
| 응답 Normalize | API 실행 결과 반환 구조 | 프로젝트 schema 검증 필요 |
| AI 주문 Tool 금지 | 주문 API도 노출 | 운영 연결 시 Tool allowlist 필요 |
| 고정·검토된 코드 | GitHub 동적 다운로드 | 버전 pinning·무결성 검토 필요 |

### 6.4 권고 역할

MVP 권고안:

1. KIS Code Assistant MCP 또는 공식 GitHub를 API 조사 보조로 사용
2. Trading MCP는 별도 격리 환경의 읽기 전용 조회 PoC로 제한
3. 운영 Morning Brief는 직접 Open API Adapter를 우선 검토
4. 주문은 애플리케이션의 승인·재검사·멱등성 계층 뒤에서만 직접 Adapter 호출
5. Trading MCP 주문 Tool은 MVP 운영 경로에서 제외

이 권고는 MCP의 기능 부족 때문이 아니라 프로젝트가 요구하는 금융 통제의 소유권을 명확히 하기 위함이다.

## 7. 요구사항 영향 분석

| 요구사항 | 영향 | 권고 변경 |
|---|---|---|
| `FR-01` | API별 환경·페이지네이션·제한이 다름 | 호출 메타데이터, 연속조회와 rate limit 추가 |
| `FR-02` | 해외 시세·주문 코드 체계와 환율 의미가 미확정 | `MarketMapping`, `FxRate` 명시 |
| `FR-03` | API 평가금액과 내부 계산의 우선순위 미정 | 원통화 내부 재계산과 검산 기준 추가 |
| `FR-05` | REST 휴장·장상태 자료의 충분성 미정 | 데이터 신선도와 시장상태 출처 분리 |
| `FR-07` | MCP는 승인 workflow를 보장하지 않음 | 승인을 프로젝트 Domain으로 명시 |
| `FR-08` | API 호출만으로 재검사·멱등성 완성 불가 | 주문 Orchestrator 요구사항 추가 |
| `FR-09` | MCP 일반 로그는 감사로그 대체 불가 | 상관관계 ID와 마스킹된 Domain 이벤트 추가 |

### 추가 요구사항

- `FR-10 Environment Guard`: 모의 Domain·계좌·`TR_ID` allowlist와 실전 설정 부재 검사
- `FR-11 Rate Limit Control`: 중앙 호출 예산, 토큰 단일 발급, 캐시와 제한된 재시도
- `FR-12 Market Mapping`: 내부 시장과 API별 시세·주문 코드를 명시적으로 매핑
- `FR-13 Data Freshness`: 데이터 유형별 기준 시각과 만료 정책
- `FR-14 Order State Machine`: 제안·승인·재검사·제출·불확실·체결 상태 관리
- `NFR-05 External Code Integrity`: MCP 동적 다운로드 코드의 버전과 무결성 통제

### 후순위 권고

- WebSocket 실시간 시세와 복수 거래소 통합
- NXT·시간외·예약·주간거래
- 전체 해외 거래소 지원
- Trading MCP 주문 실행
- 백테스트와 전략 최적화

## 8. 데이터 모델 핵심 필드

### 공통 시장 데이터

- `source`, `sourceEndpoint`, `transactionId`
- `market`, `exchange`, `symbol`, `currency`
- `asOf`, `retrievedAt`, `tradingDate`, `timezone`
- `price`, `quantity`, `volume`
- `dataStatus`, `validationWarnings`

### 시장 매핑

- `internalMarket`
- `quoteExchangeCode`
- `tradingExchangeCode`
- `countryCode`, `currency`, `timezone`
- `effectiveFrom`, `sourceVersion`

### 잔고와 평가

- `accountRefMasked`, `accountProductCode`
- `settlementBasis`, `positionQuantity`, `sellableQuantity`
- `averagePrice`, `marketPrice`
- `nativeMarketValue`, `baseMarketValue`
- `fxRateId`, `asOf`

### 환율

- `baseCurrency`, `quoteCurrency`, `rate`
- `rateType`, `source`, `asOf`, `retrievedAt`

### 주문·승인

- `proposalId`, `proposalVersion`, `approvalId`
- `market`, `symbol`, `side`, `orderType`, `quantity`, `limitPrice`
- `environment`, `strategyVersion`, `idempotencyKey`
- `approvedBy`, `approvedAt`, `approvalExpiresAt`
- `preflightSnapshotId`, `brokerOrderId`, `orderStatus`
- `correlationId`, `createdAt`, `updatedAt`

## 9. 아키텍처 영향

- 국내·해외 Adapter를 분리한다.
- 시세 코드와 주문 코드를 Domain `market`에서 직접 유도하지 않고 승인된 매핑 테이블을 사용한다.
- 인증·토큰·rate limit를 개별 Adapter 함수가 아니라 공통 Gateway에서 통제한다.
- Normalize 전 외부 응답은 AI와 Rule Engine에 전달하지 않는다.
- 주문 승인과 실행은 별도 상태 머신과 저장 경계를 가진다.
- MCP를 사용하더라도 그 반환값을 외부 응답으로 취급해 다시 검증한다.
- 동적 MCP 코드는 버전 고정과 네트워크 egress 검토 없이는 운영에 사용하지 않는다.

## 10. 우선 PoC

실제 호출은 별도 계획과 승인을 받아야 한다.

| 순위 | PoC | 성공 기준 |
|---|---|---|
| P0 | 모의 인증과 Environment Guard | 실전 Domain·`TR_ID`·설정이 구조적으로 거부됨 |
| P0 | 국내 잔고·현재가·일봉 | schema, 페이지네이션, 0수량과 기준 시각 확인 |
| P0 | 해외 잔고·현재가·일봉 | 거래소 코드, 통화, 기준 시각과 페이지네이션 확인 |
| P0 | 환율·원화 평가 | 환율 의미·기준 시각 확인 또는 외부 출처 필요 결론 |
| P1 | 국내·해외 주문 가능 금액 | 예수금·통화·가능수량 필드 검증 |
| P1 | 휴장·시장 상태 | 주문 차단에 충분한 공식 신호 확인 |
| P1 | Trading MCP 읽기 전용 | Tool schema, 모의 강제, 응답·로그·코드 버전 확인 |
| P2 | 모의주문 lifecycle | 별도 승인 하에 주문·미체결·정정취소·체결 상태 확인 |

주문 PoC는 조회 PoC와 안전 통제가 모두 통과한 뒤 별도로 승인받는다.

## 11. 확정·미확정 의사결정

### 조사로 확정 가능한 사항

- 국내·해외 Open API Adapter를 분리한다.
- 계좌 앞자리와 상품코드는 별도 필드로 취급한다.
- 환경별 Domain과 `TR_ID`를 검증한다.
- 사용자 승인·재검사·멱등성·감사로그는 프로젝트가 소유한다.
- Trading MCP 주문 Tool은 MVP에서 제외한다.
- REST 조회 PoC를 WebSocket보다 우선한다.

### 사용자 승인 필요

- 해외 MVP를 미국 시장으로 제한할지 여부
- Trading MCP 읽기 전용 PoC 포함 여부
- 환율 공식 출처 선정 절차
- 추가 요구사항 `FR-10`~`FR-14`, `NFR-05` 반영 여부
- PoC에서 실제 모의계좌 API 호출 허용 범위

### 계속 미확정

- 정확한 호출 제한 수치
- 전체 해외 거래소와 모의주문 지원 조합
- KIS 환율 필드의 계산 목적 적합성
- 주문 유형, 시장 시간과 승인 유효시간
- 기술 스택, 저장소와 배포 구조

## 12. 조사 Acceptance Criteria 결과

- [x] 국내·해외 요구 기능에 공식 API 또는 조사 상태를 연결했다.
- [x] 모의지원과 일반 기능 존재를 분리했다.
- [x] Trading MCP의 공식성, 설치, 범위와 통제 공백을 기록했다.
- [x] 요구사항 변경, 데이터 모델과 아키텍처 영향을 제시했다.
- [x] 문서 조사와 실제 PoC를 구분했다.
- [x] 실제 API 호출, 인증정보 입력과 설치를 수행하지 않았다.

## 13. 한계

- 포털의 동적 상세 문서가 일부 완전하게 노출되지 않아 공식 샘플을 교차 근거로 사용했다.
- 전체 API 응답 필드와 모든 거래소 코드는 정적 조사 범위에서 확정하지 않았다.
- 실제 모의계좌 권한, 호출 제한과 체결 동작은 검증하지 않았다.
- MCP Tool 전체 schema와 사용자 승인 부재는 설치 없는 정적 조사만으로 최종 단정하지 않고 PoC 대상으로 남겼다.
