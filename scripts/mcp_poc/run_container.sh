#!/bin/bash
# KIS Trading MCP 격리 실행 스크립트 (읽기 전용 PoC, DECISIONS.md D-004/D-009)
# - 모의(paper) 자격증명만 전달한다. 실전(KIS_APP_KEY/SECRET)은 전달하지 않는다.
# - 127.0.0.1에만 바인딩한다 (외부 노출 금지).
# - MCP_ACCESS_TOKEN은 매 실행마다 새로 생성해 로컬 파일(.mcp_token, git-ignored)에만 저장한다.
set -euo pipefail
cd "$(dirname "$0")"

REPO_ROOT="$(cd ../.. && pwd)"
ENV_FILE="$REPO_ROOT/.env"

if [ ! -f "$ENV_FILE" ]; then
  echo "[ERROR] .env 파일이 없습니다: $ENV_FILE" >&2
  exit 1
fi

# .env 값을 이 스크립트만 사용하는 지역 변수로 로드 (echo/print 하지 않음)
KIS_VIRTUAL_APP_KEY=$(grep -E '^KIS_VIRTUAL_APP_KEY=' "$ENV_FILE" | cut -d= -f2-)
KIS_VIRTUAL_APP_SECRET=$(grep -E '^KIS_VIRTUAL_APP_SECRET=' "$ENV_FILE" | cut -d= -f2-)
KIS_VIRTUAL_ACCOUNT_ID=$(grep -E '^KIS_VIRTUAL_ACCOUNT_ID=' "$ENV_FILE" | cut -d= -f2-)

if [ -z "$KIS_VIRTUAL_APP_KEY" ] || [ -z "$KIS_VIRTUAL_APP_SECRET" ] || [ -z "$KIS_VIRTUAL_ACCOUNT_ID" ]; then
  echo "[GUARD] 모의 자격증명이 .env에 없습니다. 중단합니다." >&2
  exit 1
fi

PAPER_STOCK="${KIS_VIRTUAL_ACCOUNT_ID:0:8}"
TOKEN=$(openssl rand -hex 24)
echo -n "$TOKEN" > .mcp_token
chmod 600 .mcp_token

docker rm -f kis-trade-mcp >/dev/null 2>&1 || true

docker run -d \
  --name kis-trade-mcp \
  -p 127.0.0.1:3000:3000 \
  -e MCP_HOST=0.0.0.0 \
  -e MCP_ACCESS_TOKEN="$TOKEN" \
  -e KIS_PAPER_APP_KEY="$KIS_VIRTUAL_APP_KEY" \
  -e KIS_PAPER_APP_SECRET="$KIS_VIRTUAL_APP_SECRET" \
  -e KIS_PAPER_STOCK="$PAPER_STOCK" \
  -e KIS_PROD_TYPE="01" \
  kis-trade-mcp:b093e42 >/dev/null

echo "[OK] 컨테이너 시작됨 (127.0.0.1:3000). 토큰은 .mcp_token 파일에만 저장됨."
