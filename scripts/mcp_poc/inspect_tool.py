import asyncio
import json
import sys
from pathlib import Path

from mcp import ClientSession
from mcp.client.sse import sse_client

TOKEN_PATH = Path(__file__).parent / ".mcp_token"
URL = "http://127.0.0.1:3000/sse"


async def main():
    target = sys.argv[1] if len(sys.argv) > 1 else "domestic_stock"
    token = TOKEN_PATH.read_text().strip()
    headers = {"Authorization": f"Bearer {token}"}

    async with sse_client(url=URL, headers=headers) as (read, write):
        async with ClientSession(read, write) as session:
            await session.initialize()
            tools = (await session.list_tools()).tools
            for t in tools:
                if t.name == target:
                    print("DESCRIPTION:\n", t.description)
                    print("\nINPUT SCHEMA:\n", json.dumps(t.inputSchema, ensure_ascii=False, indent=2))
                    return
            print("not found")


if __name__ == "__main__":
    asyncio.run(main())
