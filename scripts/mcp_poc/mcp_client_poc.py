"""KIS Trading MCP 읽기 전용 PoC 클라이언트.

DECISIONS.md D-004/D-009, docs/06 14장 범위: Tool 목록 확인 + 읽기 전용 Tool 1~2개 호출만 수행.
주문 관련 Tool은 호출하지 않는다. 인증정보/토큰 원문은 출력하지 않는다.
"""
import asyncio
import json
import sys
from pathlib import Path

from mcp import ClientSession
from mcp.client.sse import sse_client

TOKEN_PATH = Path(__file__).parent / ".mcp_token"
URL = "http://127.0.0.1:3000/sse"


async def main():
    token = TOKEN_PATH.read_text().strip()
    headers = {"Authorization": f"Bearer {token}"}

    async with sse_client(url=URL, headers=headers) as (read, write):
        async with ClientSession(read, write) as session:
            await session.initialize()

            tools_result = await session.list_tools()
            tools = tools_result.tools
            print(f"[TOOLS] 총 {len(tools)}개 등록됨")
            for t in tools:
                print(f"  - {t.name}: {(t.description or '')[:60]}")

            if len(sys.argv) > 1 and sys.argv[1] == "list-only":
                return

            # 읽기 전용 Tool 하나를 이름으로 찾아 실제 호출 (주문 관련 이름은 제외)
            target_keywords = ["현재가", "price", "quote"]
            candidate = None
            for t in tools:
                name_l = (t.name + " " + (t.description or "")).lower()
                if any(k.lower() in name_l for k in target_keywords) and "주문" not in name_l and "order" not in name_l:
                    candidate = t
                    break

            if not candidate:
                print("[호출 생략] 조건에 맞는 읽기 전용 Tool을 찾지 못함")
                return

            print(f"\n[호출 대상] {candidate.name}")
            print(f"[스키마] {json.dumps(candidate.inputSchema, ensure_ascii=False)[:1500]}")


if __name__ == "__main__":
    asyncio.run(main())
