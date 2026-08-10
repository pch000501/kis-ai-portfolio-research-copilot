# API 연동 명세서

| 항목 | 내용 |
|---|---|
| 문서 상태 | 초안 (검토 대기), P0·P1 PoC 반영 완료 |
| 버전 | 0.2 |
| 기준일 | 2026-08-08 |
| 관련 문서 | `docs/05-KIS-API-MCP-조사결과.md`, `docs/06-조회전용-PoC-계획.md` 16~18장, `docs/07` 6장(Gateway), `docs/08`(데이터 모델) |

> 이 문서는 `docs/05`(공식 조사)와 `docs/06`(실제 PoC 검증)의 결과를 KIS Adapter Gateway 구현에 바로 쓸 수 있는 형태로 정리한 것이다. `상태` 열의 `CONFIRMED (PoC)`는 실제 모의 호출로 검증됐다는 뜻이고, 나머지는 공식 문서 조사만 된 상태다.

---

## 1. 공통 규칙

### 1.1 공통 헤더

모든 REST 호출에 공통으로 적용한다 (Gateway가 중앙에서 부착, 개별 호출부가 조립하지 않음).

| 헤더 | 값 |
|---|---|
| `content-type` | `application/json; charset=utf-8` |
| `authorization` | `Bearer {access_token}` |
| `appkey` / `appsecret` | 모의(paper) App Key/Secret. **실전 값은 이 시스템 설정에 존재해서는 안 됨** (`FR-10`) |
| `tr_id` | API별 값 (아래 표) |
| `custtype` | `P` (개인) |

### 1.2 Environment Guard 체크리스트 (호출 전 필수, `FR-10`)

1. `base_url`이 모의(`vts`) 도메인인지 확인 (`https://openapivts.koreainvestment.com:29443`, `docs/06` PoC로 실제 응답 확인됨)
2. 요청하려는 `tr_id`가 모의용 allowlist에 있는지 확인 (실전/모의 `TR_ID`가 다른 API가 있음 — 4·5장 표 참조)
3. 설정에 실전 App Key/Secret이 존재하지 않는지 확인
4. 세 조건 중 하나라도 실패하면 호출 자체를 생성하지 않고 즉시 오류 반환

### 1.3 Rate Limit 정책 (`FR-11`)

- 실측(`docs/06` 16장): 0.3초 간격 → "초당 거래건수를 초과하였습니다"(`rt_cd=1`, HTTP 500) 실패. 1.1초 간격 → 성공.
- 운영 기본값: **호출 간 최소 1.2초 간격**을 기본으로 하고, 실제 계정 한도 확인 후 조정한다. 초과 응답은 무한 재시도하지 않고 상위로 오류 전파한다.
- 접근토큰은 Gateway가 단일 경로로 발급·재사용한다. 재발급은 공식 안내 기준 1분당 1회로 제한한다(`docs/05` 3.3).

### 1.4 오류 응답 공통 파싱

모든 응답은 `rt_cd`(0=정상), `msg_cd`, `msg1`을 공통으로 가진다. `rt_cd≠0`이면 `dataStatus=INVALID` 또는 `MISSING`으로 정규화하고 원문 메시지를 `AuditEvent.summary`에 남긴다(민감정보 없음을 확인한 필드이므로 기록 가능).

---

## 2. 인증 API

| 기능 | Method/Endpoint | 요청 | 응답 핵심 | 상태 |
|---|---|---|---|---|
| 접근토큰 발급 | `POST /oauth2/tokenP` | `{grant_type: client_credentials, appkey, appsecret}` | `access_token`, `expires_in` | `CONFIRMED (PoC)` |
| 접근토큰 폐기 | `POST /oauth2/revokeP` | `{appkey, appsecret, token}` | 상태 코드만 | `CONFIRMED (PoC)` |

PoC 결과: 토큰은 절대 로그·문서에 원문 기록하지 않는다(마스킹 함수 적용, `docs/06` §7). Gateway는 세션 종료 또는 스케줄에 따라 토큰을 폐기한다.

---

## 3. 국내주식 API

| 기능 (관련 FR) | TR_ID (모의) | Method/Endpoint | 핵심 요청 파라미터 | 핵심 응답 → Domain 매핑 (`docs/08`) | 상태 |
|---|---|---|---|---|---|
| 주식잔고조회 (`FR-01`) | `VTTC8434R` | `GET /uapi/domestic-stock/v1/trading/inquire-balance` | `CANO, ACNT_PRDT_CD, INQR_DVSN=02, UNPR_DVSN=01, ...` | `output1[]→Position`, `output2[]→CashBalance` | `CONFIRMED (PoC)` |
| 주식현재가 시세 (`FR-01`) | `FHKST01010100` | `GET /uapi/domestic-stock/v1/quotations/inquire-price` | `FID_COND_MRKT_DIV_CODE=J, FID_INPUT_ISCD` | `output→MarketQuote` (기준시각 필드 없음 — `retrievedAt` 클라이언트 스탬핑 필수) | `CONFIRMED (PoC)` |
| 국내주식기간별시세(일봉) (`FR-01`) | `FHKST03010100` | `GET /uapi/domestic-stock/v1/quotations/inquire-daily-itemchartprice` | `FID_COND_MRKT_DIV_CODE=J, FID_INPUT_ISCD, FID_INPUT_DATE_1/2, FID_PERIOD_DIV_CODE=D` | `output2[]→DailyBar` (필드: `stck_bsop_date, stck_clpr/oprc/hgpr/lwpr, acml_vol`) | `CONFIRMED (PoC)` |
| 매수가능조회 (`FR-08`) | `VTTC8908R` | `GET /uapi/domestic-stock/v1/trading/inquire-psbl-order` | `CANO, ACNT_PRDT_CD, PDNO, ORD_UNPR, ORD_DVSN=01(시장가), CMA_EVLU_AMT_ICLD_YN=N, OVRS_ICLD_YN=N` | `output→CashBalance.withdrawableAmount`(`ord_psbl_cash`), 최대매수수량(`max_buy_qty`) | `CONFIRMED (PoC)` |
| ETF NAV 비교추이(종목) | `FHPST02440000` | `GET /uapi/etfetn/v1/quotations/nav-comparison-trend` | `FID_COND_MRKT_DIV_CODE=J, FID_INPUT_ISCD` | `output1.stck_prpr`(시장가) vs `output2.nav`(NAV) → 괴리율(`docs/08` 신규 필드 후보) | `CONFIRMED (PoC, 2026-08-07)` — 069500 괴리율 +0.1614%, 148070 괴리율 +0.0641% 실측(`scripts/poc/kis_poc_etf_nav.py`) |
| 매도가능수량조회 | `TTTC8408R` (실전 전용 확인) | `/uapi/domestic-stock/v1/trading/inquire-psbl-sell` | — | `Position.sellableQuantity` | **`NOT_SUPPORTED` (모의, PoC로 확인)** — 응답 `EGW02006 "모의투자 TR 이 아닙니다"`. 공식 샘플에 모의용 `TR_ID` 분기 자체가 없음. 모의에서는 잔고조회(`VTTC8434R`) 응답의 보유수량으로 대체 추정 필요 |
| 주식주문(현금, 매수) | `VTTC0802U` | `POST /uapi/domestic-stock/v1/trading/order-cash` | `CANO, ACNT_PRDT_CD, PDNO, ORD_DVSN=00(지정가), ORD_QTY, ORD_UNPR(호가단위 준수 필수)` + 본문 해시(`POST /uapi/hashkey` → `hashkey` 헤더) | `OrderExecution`(`output.ODNO`=주문번호) | `CONFIRMED (PoC, 2026-08-10)` — 장중 실제 접수·체결 성공(`rt_cd=0, msg_cd=40600000 "모의투자 매수주문이 완료 되었습니다"`, `ODNO=0000021894`, 잔고조회로 `hldg_qty=1` 반영 확인). **호가단위(tick size) 미준수 시 `msg_cd=40030000 "호가단위 오류"`로 거부됨** — 지정가는 KRX 호가단위 규칙(2천/5천/2만/5만/20만/50만원 구간별 1/5/10/50/100/500/1000원)에 맞춰 반올림해야 함(`scripts/poc/kis_poc_p2_order.py`의 `round_to_tick_size()`). 해시키 발급 직후 주문 호출까지 최소 1.2초 간격 필요(연속 호출 시 `EGW00201` 초당거래건수초과 재현됨) |
| 주식주문(현금, 매도) | `VTTC0801U` | `POST /uapi/domestic-stock/v1/trading/order-cash` | 매수와 동일 파라미터 | `OrderExecution`(`output.ODNO`=주문번호) | `CONFIRMED (PoC, 2026-08-10)` — 장중 실제 접수 성공(`rt_cd=0, msg_cd=40590000 "모의투자 매도주문이 완료 되었습니다"`, `ODNO=0000025892`). TR_ID는 공식 저장소(`koreainvestment/open-trading-api`, `backtester/kis_backtest/providers/kis/constants.py`의 `CASH_SELL_PAPER`)에서 확인. **관찰**: 접수 직후 잔고조회에서 `hldg_qty`(보유수량)는 즉시 줄지 않고 `ord_psbl_qty`(추가매도가능수량)만 먼저 반영됨 — 체결과 잔고 갱신 시점이 다를 수 있어 `hldg_qty` 하나만으로 매도 완료를 단정하면 안 됨(알려진 gap, `docs/07` 8장) |
| 주식주문(정정취소) | `SAMPLE_ONLY` | `/uapi/domestic-stock/v1/trading/order-rvsecncl` | — | `OrderExecution` 상태 갱신 | `SAMPLE_ONLY`, P2 대상 |
| 국내휴장일조회 | `CTCA0903R` (실전 전용 확인) | `GET /uapi/domestic-stock/v1/quotations/chk-holiday` | `BASS_DT(YYYYMMDD), CTX_AREA_FK, CTX_AREA_NK` | 시장 상태 판단 보조 | **`NOT_SUPPORTED` (모의, PoC로 확인)** — `EGW02006 "모의투자 TR 이 아닙니다"`. **공식 문서가 "원장서비스 연관, 1일 1회 호출 권장"이라 명시**하므로 실전에서도 호출 빈도를 엄격히 제한해야 함. 모의 환경의 시장 상태 판단은 대안 필요(6장) |

> 국내 잔고 특이사항(`docs/05` 4장): 당일 전량매도 후 수량 0이 D-2까지 표시될 수 있음 → `docs/08` `Position.positionNote`로 보완. 실전 50건/모의 20건 이후 연속조회 필요(페이지네이션, `CTX_AREA_FK100/NK100`).

> **국내 ETF 지원 확인(2026-08-07 PoC)**: 시세(`FHKST01010100`)·일봉(`FHKST03010100`) 모두 개별주와 동일한 요청으로 ETF(`069500` KODEX 200, `148070` KODEX 국고채10년)를 정상 조회함(`rt_cd=0`). 응답 `output.rprs_mrkt_kor_name="ETF"`로만 구분되고 별도 엔드포인트·파라미터 불필요.

---

## 4. 해외주식 API

| 기능 (관련 FR) | TR_ID (모의) | Method/Endpoint | 핵심 요청 파라미터 | 핵심 응답 → Domain 매핑 | 상태 |
|---|---|---|---|---|---|
| 해외주식 현재체결가 (`FR-01, FR-12`) | `HHDFS00000300` (공통) | `GET /uapi/overseas-price/v1/quotations/price` | `AUTH="", EXCD(=quoteExchangeCode, 예 NAS), SYMB` | `output→MarketQuote`. `output.rsym` 필드가 `D+거래소+종목` 형식(예: `DNASAAPL`)임을 PoC로 확인 | `CONFIRMED (PoC)` |
| 종목_지수_환율기간별시세(일봉) (`FR-01`) | `FHKST03030100` (공통) | `GET /uapi/overseas-price/v1/quotations/inquire-daily-chartprice` | `FID_COND_MRKT_DIV_CODE=N, FID_INPUT_ISCD(순수 티커, 예 "AAPL" — rsym 형식 아님), FID_INPUT_DATE_1/2, FID_PERIOD_DIV_CODE=D` | `output2[]→DailyBar` | `CONFIRMED (PoC)`, **단 다우30/나스닥100/S&P500 구성종목만 지원**(공식 예제 주석, `docs/05` 4장). 벗어나는 종목은 별도 API(해외주식기간별시세, 미조사) 필요 |
| 해외주식 잔고조회 (`FR-01`) | `VTTS3012R` | `GET /uapi/overseas-stock/v1/trading/inquire-balance` | `CANO, ACNT_PRDT_CD, OVRS_EXCG_CD(=tradingExchangeCode, 예 NASD), TR_CRCY_CD` | `output1[]→Position`, `output2→CashBalance(외화)` | `CONFIRMED (PoC)` (빈 잔고 케이스만 검증, 실보유 케이스는 P1/운영 단계 재확인) |
| 해외주식 체결기준현재잔고 (환율 후보 출처) | `VTRP6504R` | `GET /uapi/overseas-stock/v1/trading/inquire-present-balance` | `CANO, ACNT_PRDT_CD, WCRC_FRCR_DVSN_CD, NATN_CD=000, TR_MKET_CD=00, INQR_DVSN_CD=00` | `output2[].frst_bltn_exrt → FxRate.rate` (통화별, `docs/08` 3.4 `HYPOTHESIS`) | `CONFIRMED (PoC)` |
| 해외주식 매수가능금액조회 (`FR-08`) | `VTTS3007R` | `GET /uapi/overseas-stock/v1/trading/inquire-psamount` | `CANO, ACNT_PRDT_CD, OVRS_EXCG_CD(=tradingExchangeCode), OVRS_ORD_UNPR, ITEM_CD` | `output→CashBalance.withdrawableAmount`(`ord_psbl_frcr_amt`), **`output.exrt`(환율) 추가 확인 — `FxRate` 3번째 후보 출처, `VTRP6504R`의 `frst_bltn_exrt`와 동일 수준(1418.80) 교차 검증됨** | `CONFIRMED (PoC)` |
| 해외주식 주문(나스닥/뉴욕/아멕스, 매수) | `VTTT1002U` | `POST /uapi/overseas-stock/v1/trading/order` | `CANO, ACNT_PRDT_CD, OVRS_EXCG_CD=NASD, PDNO, ORD_QTY, OVRS_ORD_UNPR, SLL_TYPE=""(매수), ORD_SVR_DVSN_CD="0", ORD_DVSN="00"(모의는 지정가만)` + 해시키 | `OrderExecution`(응답 필드는 국내와 동일 `ODNO` 등, 공식 샘플 `chk_order.py` `COLUMN_MAPPING`으로 확인) | `PARTIALLY_CONFIRMED (PoC, 2026-08-10)` — `rt_cd=1, msg_cd=40100000 "모의투자 영업일이 아닙니다"`로 거부됨, 형식(TR_ID·파라미터)은 정상 접수되나 **실제 체결은 미국 시장 운영시간 재실행으로 아직 미확인** |
| 해외주식 주문(나스닥/뉴욕/아멕스, 매도) | `VTTT1001U` | `POST /uapi/overseas-stock/v1/trading/order` | 매수와 동일 파라미터 + `SLL_TYPE="00"`(매수는 `""`) | `OrderExecution` | `DOCUMENTED (문헌 교차검증, 2026-08-10)` — 공식 샘플(`examples_llm/overseas_stock/order/order.py`)의 기계적 치환 로직은 `VTTT1006U`를 만들지만, 독립된 세 출처(같은 파일 docstring, `legacy/Sample01/kis_ovrseastk.py`, KIS 공식 모의계좌 Postman 컬렉션)가 전부 `VTTT1001U`로 일치해 채택. **실행 PoC는 미국 시장 운영시간(한국시간 밤)에 예정**(`scripts/poc/kis_poc_p2_overseas_sell_order.py`) — 아직 라이브 응답 미확인 |
| 해외주식 정정취소 | `VTTT1004U` | `order_rvsecncl` 계열 | — | `OrderExecution` 상태 갱신 | `DOCUMENTED`, P2 대상 |
| 해외주식 미체결/체결내역 | `SAMPLE_ONLY` (모의 세부 `TR_ID` 재확인) | `inquire_nccs` / `inquire_ccnl` | — | `OrderExecution` 조회 | `SAMPLE_ONLY`, P1/P2 대상 |
| 해외 휴장일조회 | `CTOS5011R` (실전 전용 확인) | `GET /uapi/overseas-stock/v1/quotations/countries-holiday` | `TRAD_DT(YYYYMMDD), CTX_AREA_NK, CTX_AREA_FK` | 시장 상태 판단 보조 | **`NOT_SUPPORTED` (모의, PoC로 확인)** — `EGW02006 "모의투자 TR 이 아닙니다"`. 국내와 동일하게 모의 환경 대안 필요 |

> 시장 코드 이중성 실증(`docs/06` 16장): 시세는 `EXCD=NAS`, 계좌/잔고는 `OVRS_EXCG_CD=NASD` — 동일 거래소라도 API 목적에 따라 코드가 다르다. `MarketMapping`(`docs/08` 3.1)이 이 매핑을 전담한다.

> **해외 ETF 지원 확인(2026-08-07 PoC)**: `QQQ`(나스닥100 추종 ETF, 지수 구성종목 자체는 아님)로 시세·일봉 모두 정상 조회됨(`rt_cd=0`) — "다우30/나스닥100/S&P500 구성종목만 지원" 제약이 ETF 자체를 배제하지는 않는 것으로 보인다. 단, 시세 응답의 `output.ordy` 필드가 `"매도불가"`로 나옴 — 매수 조회 목적으로는 무해하나, 이 계좌·상품 기준 매도 가능 여부는 실제 매도 주문 PoC 때 별도 확인 필요.

---

## 5. Trading MCP 인터페이스 (참고용, 운영 미포함)

`docs/07` 7장에 따라 MCP는 운영 데이터 흐름에 포함되지 않는다. 아래는 향후 재검토 시 참고할 인터페이스 요약이다(`docs/06` 17장 PoC 근거).

| 항목 | 내용 |
|---|---|
| 연결 방식 | Docker + SSE, `127.0.0.1`만 바인딩, `MCP_ACCESS_TOKEN` Bearer 인증 |
| Tool 구조 | 8개 게이트웨이 Tool(`domestic_stock` 등), 내부적으로 `api_type` 파라미터로 166개 API 라우팅 |
| 환경 기본값 | `env_dv` 기본값 `'demo'`(모의) |
| 계좌 처리 | `cano`/`acnt_prdt_cd`는 서버가 자동 주입, 클라이언트가 지정 불가 |
| 버전 고정 | 커밋 `b093e42ba32d1df5f5ddad7a71cb715cbc800832`에 고정해 사용 (`NFR-05`) |
| 제외 범위 | 주문 관련 `api_type`(`order_cash`, `order_rvsecncl` 등) 호출 금지 |

---

## 6. Gateway 구현 체크리스트

- [ ] 1.2절 Environment Guard 3개 조건을 모든 호출 전 통과시킨다.
- [ ] 모든 응답 수신 즉시 `retrievedAt`을 부여한다 (3~4장 표의 모든 API에 기준시각 필드가 없음).
- [ ] `MarketMapping`을 거치지 않은 시장 코드로는 호출을 생성하지 않는다.
- [ ] 4장의 해외 일봉 API는 다우30/나스닥100/S&P500 외 종목에 사용하지 않는다(별도 API 조사 전까지).
- [ ] Rate Limit 1.2초 기본 간격을 지키고, 초과 응답을 무한 재시도하지 않는다.
- [ ] `rt_cd≠0` 응답은 `dataStatus`로 명시적으로 표현하고 0으로 대체하지 않는다.
- [ ] 휴장일조회(국내·해외)와 매도가능수량조회(국내)는 모의 도메인에서 호출하지 않는다 — PoC로 `NOT_SUPPORTED` 확인됨(`EGW02006`). 대체 로직(6.1절) 필요.

### 6.1 모의투자 미지원 API에 대한 대안 (P1 PoC로 확인된 공백)

- **매도가능수량**: 잔고조회(`VTTC8434R`) 응답의 보유 종목 정보로 대체 추정한다 (별도 API 호출 불필요/불가).
- **휴장·시장 상태**: REST 휴장일조회가 모의에서 전부 미지원이므로, ①클라이언트 측 캘린더 로직(공휴일 테이블), ②`docs/05` 4장이 언급한 WebSocket 장운영정보, ③가격 조회 API의 오류/특이 응답 코드 관찰 중 하나를 후속 결정으로 선택해야 한다. 이 문서는 대안을 확정하지 않는다.

---

## 7. Acceptance Criteria

- [ ] 3~4장에 정의된 모든 `CONFIRMED (PoC)` API는 Gateway 구현 후 동일 파라미터로 재검증 가능하다.
- [ ] 실전 `TR_ID`가 코드 어디에도 하드코딩되어 있지 않다.
- [ ] 해외 일봉 API의 종목 범위 제약이 호출 전 검사 로직에 반영되어 있다(허용 목록 또는 사전 경고).
- [ ] 시세용/거래용 거래소 코드가 하나의 상수로 혼용되는 코드가 없다.

---

## 8. 미확정 사항

- `DOCUMENTED`/`SAMPLE_ONLY` 상태로 남은 API(정정취소, 체결·미체결)의 모의 `TR_ID` 세부 확정 — 필요 시 추가 PoC
- 국내주식 매도 주문, 해외주식 주문의 정확한 모의 `TR_ID`와 요청 파라미터 — 매수 PoC와 동일한 방식으로 추가 확인 필요
- 다우30/나스닥100/S&P500 외 해외 종목의 일봉 조회 API
- 정확한 Rate Limit 수치 (매수 주문 PoC로 해시키→주문 호출 간 최소 1.2초 필요는 확인됨)
- 모의 환경 시장 상태(휴장) 판단 대안 (6.1절, 3가지 후보 중 미선택)

## 9. 다음 단계

1. ~~P1 PoC(주문 가능 금액, 휴장·시장 상태)~~ — 완료(2026-08-08). 결과는 3~4장, 6.1절 참조
2. 기술 스택 결정 후 Gateway 구현 착수 (`DECISIONS.md` D-011, Next.js + TypeScript로 확정됨)
3. ~~시장 상태 판단 대안(6.1절) 결정~~ — 임시 결정(2026-08-10). 평일 09:00–15:30 KST 휴리스틱(`determineKrxMarketStatus`)으로 채움, 공휴일 테이블 없음(알려진 gap). 실제 API 거부 응답이 최종 안전망 역할을 하므로 P2 운영에는 지장 없음
4. ~~P2(주문 PoC) 매수 요청 형식 실증~~ — 완료(2026-08-07). `VTTC0802U`/해시키/파라미터 형식 확인
5. ~~장중 재실행으로 실제 접수·체결 확인~~ — 완료(2026-08-10). 호가단위 반올림 추가 후 `ODNO=0000021894`로 실제 체결
6. ~~`KisGateway.submitOrder()` 구현 + Order Orchestrator Submitted 이후 상태 연결~~ — 완료(2026-08-10). `submitProposal()`이 재검사→제출까지 담당, `/order-review` UI에서 실제 계좌로 종단간 실증(`brokerOrderId=0000024057`, `docs/07` 8장)
7. ~~매도 주문 PoC~~ — 완료(2026-08-10). `VTTC0801U`로 실제 접수 확인, `KisGateway.submitDomesticOrder`에 편입
8. 해외주식 주문 PoC — 국내와 동일한 방식으로 추가 실증 필요
9. 체결 확인(`Submitted → Filled`) API — 미체결/체결내역 조회가 `SAMPLE_ONLY`라 아직 미구현
