# KIS AI Global Portfolio Research Copilot

한국투자증권(KIS) Open API와 Trading MCP를 활용해 국내·해외 주식 포트폴리오 리서치를 지원하는 AI Research Copilot 프로젝트입니다. **모의투자 전용**이며 자동매매 시스템이 아닙니다.

## 왜 만드는가 / 누가 쓰는가 / 성공 기준

- **목적**: 반복적인 데이터 수집·원화 환산·비중 계산·위험 점검·브리핑 작성을 시스템이 지원하되, 판단과 주문 권한은 항상 사용자에게 남긴다.
- **사용자**: 자산배분 및 포트폴리오 리서치를 지원하는 신입 RA.
- **성공 기준**: 리서치 준비시간 단축, 데이터 출처·기준 시각 추적 가능, 승인 없는 주문·실계좌 주문·중복 주문 0건, AI 의견-근거 데이터 연결률 100%.

자세한 내용은 [`docs/00-프로젝트헌장.md`](docs/00-프로젝트헌장.md) 참조.

## 금융 안전 원칙 (요약)

- 실계좌는 사용하지 않는다. 모의투자만 사용한다.
- AI는 설명만 한다. 판단은 Code / Rule Engine이 수행한다.
- 모든 주문은 사용자의 명시적 승인 + 실행 직전 재검사를 거친다.
- AI 단독 주문, 완전자동매매를 금지한다.
- 인증정보, 토큰, 전체 계좌번호는 코드·문서·로그·프롬프트에 기록하지 않는다.
- 누락 데이터를 0으로 처리하지 않는다.

전체 원칙은 [`PM_GUIDE.md`](PM_GUIDE.md), 저장소 작업 규칙은 [`AGENTS.md`](AGENTS.md) 참조.

## 현재 상태

문서화 + 조회 전용 PoC(P0/P1, Trading MCP) + 기술 스택 확정 + Next.js 스캐폴딩을 마치고, MVP 아키텍처 6개 컴포넌트(**KIS Adapter Gateway**, **Portfolio/FX 계산**, **Rule Engine**, **Order Orchestrator**, **AI Copilot**(템플릿 생성기 기반), **Audit Log**(인메모리))를 모두 1차 구현했습니다. 이어서 **US-01 Morning Brief**, **US-02/US-03 리밸런싱 후보 검토·주문 승인**, **감사 로그 열람 화면**을 실제 UI/API로 종단간 연결했습니다. `/`(Morning Brief), `/order-review`(후보 평가 → 주문안 생성 → 승인/거절), `/audit-log?correlationId=`(흐름 재구성)가 실제 KIS 모의 API·저장소로 동작합니다. 주문 규모 산정 정책("비중 편차 전량 리밸런싱")과 최대낙폭(MDD) 계산 정책(평가금액 이력의 이동 고점 대비 최대 하락률, 관측치 2개 미만이면 `null`)을 모두 가설로 확정해, **실제 계좌·실제 시세로 후보 평가 → 주문안 생성 → 승인까지 전체 안전 경로가 실제로 동작하는 것을 확인했습니다**(BUY 4주, 예상 924,000원, 재승인 시도는 409로 정확히 거부). 남은 것은 두 개의 승인 게이트뿐입니다 — 실제 주문 제출(Submitted 이후, 모의 주문 TR_ID 미확정 + 별도 승인 필요, P2)과 실제 LLM 연동(AI 모델 결정 필요). 최신 진행 상황은 [`DECISIONS.md`](DECISIONS.md)를 참고하세요.

## 문서 구조

| 문서 | 내용 |
|---|---|
| [`PM_GUIDE.md`](PM_GUIDE.md) | 프로젝트 운영 매뉴얼 (최상위 원칙, 우선순위 1순위) |
| [`PROJECT_CONTEXT.md`](PROJECT_CONTEXT.md) | 참여자용 빠른 요약 |
| [`AGENTS.md`](AGENTS.md) | 저장소 작업 지침 |
| [`DECISIONS.md`](DECISIONS.md) | 주요 의사결정 이력 |
| [`docs/00-프로젝트헌장.md`](docs/00-프로젝트헌장.md) | 목적·범위·성공 지표 |
| [`docs/01-요구사항정의서.md`](docs/01-요구사항정의서.md) | 기능/비기능 요구사항, Acceptance Criteria |
| [`docs/02-사용자시나리오.md`](docs/02-사용자시나리오.md) | 사용자 시나리오(US-01~US-05) |
| [`docs/03-AS-IS-TO-BE.md`](docs/03-AS-IS-TO-BE.md) | 업무 전환 정의 |
| [`docs/04-KIS-API-MCP-조사계획.md`](docs/04-KIS-API-MCP-조사계획.md) | 공식 API·MCP 조사 계획 |
| [`docs/05-KIS-API-MCP-조사결과.md`](docs/05-KIS-API-MCP-조사결과.md) | 공식 API·MCP 조사 결과 + PoC 검증 반영 |
| [`docs/06-조회전용-PoC-계획.md`](docs/06-조회전용-PoC-계획.md) | 조회 전용 PoC 계획 및 실행 결과 (KIS API 직접 호출 + Trading MCP) |
| [`docs/07-시스템아키텍처설계서.md`](docs/07-시스템아키텍처설계서.md) | 컴포넌트 구조, 데이터 흐름, 주문 상태 머신, 아키텍처 리스크 |
| [`docs/08-데이터모델정의서.md`](docs/08-데이터모델정의서.md) | 핵심 엔터티·필드 정의, ERD |
| [`docs/09-API연동명세서.md`](docs/09-API연동명세서.md) | KIS TR_ID·엔드포인트별 상세 명세, Gateway 구현 체크리스트 |

## 저장소 구조

```
src/app/                  Next.js App Router 엔트리 (/: Morning Brief, /order-review: 후보 검토·승인, /audit-log: 감사 로그, api/: 라우트 핸들러)
src/services/kis-gateway/ KIS Adapter Gateway 1차 구현 (Environment Guard·Rate Limiter·정규화, 보유종목 조회 포함)
src/services/portfolio-state/ Gateway 조회 + PortfolioSnapshot 계산 공통화 (Morning Brief·후보 검토가 공유, MDD 이력 연동)
src/services/portfolio-history/ 평가금액 관측 이력 인메모리 저장소 (MDD 계산용, durable storage는 별도 결정 필요, NFR-02)
src/services/morning-brief/ Morning Brief 오케스트레이션 (Gateway+Portfolio+Rule Engine+AI Copilot+Audit Log 연결)
src/services/order-review/ 후보 검토 오케스트레이션 (시세 조회+사이징+Rule Engine 재평가+주문안 생성)
src/services/order-orchestrator/ 주문안 인메모리 저장소 + 승인/거절 처리 (durable storage는 별도 결정 필요, NFR-02)
src/services/audit-log/   Audit Log 인메모리 저장소 (durable storage는 별도 결정 필요, NFR-02)
src/domain/portfolio/     Portfolio/FX 계산 1차 구현 (순수 함수, FR-02/FR-03, MDD 계산 정책 포함)
src/domain/rule-engine/   Rule Engine 1차 구현 (순수 함수, FR-04, 가설 규칙 5종 + 집계)
src/domain/order-orchestrator/ Order Orchestrator 1차 구현 (순수 함수, FR-07/08/14, 사이징 정책 포함, Submitted 이전까지)
src/domain/ai-copilot/    AI Copilot 1차 구현 (FR-06, 결정론적 템플릿 생성기 + 근거 검증, 실제 LLM 미연결)
src/domain/audit-log/     Audit Log 순수 함수 1차 구현 (FR-09, 이벤트 생성·민감정보 탐지·흐름 재구성)
src/types/                Domain 타입 (kis-domain.ts, portfolio.ts, rule-engine.ts, order.ts, ai-briefing.ts, audit.ts — docs/08 기반)
src/lib/                  공통 유틸리티 (아직 비어 있음)
tests/unit/               도메인/규칙/주문/AI Copilot/Audit Log/Morning Brief/후보검토 단위 테스트 (vitest)
scripts/poc/    PoC 전용 스크립트 (애플리케이션 코드 아님, src/에 편입하지 않음)
data/           수집·정규화 데이터 (git에는 커밋되지 않음)
logs/           운영 로그 (git에는 커밋되지 않음)
docs/           프로젝트 문서
```

## 개발 서버 실행

기술 스택은 Next.js + TypeScript로 확정됐습니다(`DECISIONS.md` D-011).

```bash
npm install
npm run dev       # http://localhost:3000 — 로컬 .env(모의투자 인증정보) 필요, Morning Brief가 실제 KIS API를 조회함
npm run typecheck # tsc --noEmit
npm run lint
npm run test      # vitest (도메인/규칙/오케스트레이션 단위 테스트)
npm run build
```

## KIS Adapter Gateway 스모크 테스트

`src/services/kis-gateway`가 실제 모의 API와 통신하는지 확인합니다(로컬 `.env` 필요, 값은 커밋하지 않음).

```bash
npx tsx scripts/gateway-smoke-test.ts
```

## 조회 전용 PoC 실행

모의투자 인증정보가 로컬 `.env`(git-ignored)에 설정되어 있어야 합니다. 값은 절대 커밋하거나 공유하지 않습니다. 자세한 안전장치는 [`scripts/poc/README.md`](scripts/poc/README.md) 참조.

```bash
scripts/poc/.venv/bin/python scripts/poc/kis_poc.py [국내종목코드] [해외거래소코드] [해외계좌거래소코드] [해외종목코드]
```
