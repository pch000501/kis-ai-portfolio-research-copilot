import asyncio
import json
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
            result = await session.call_tool(
                "domestic_stock",
                {
                    "api_type": "inquire_price",
                    "params": {
                        "env_dv": "demo",
                        "fid_cond_mrkt_div_code": "J",
                        "fid_input_iscd": "005930",
                    },
                },
            )
            for block in result.content:
                text = getattr(block, "text", None)
                if text:
                    print(text[:2000])
                else:
                    print(repr(block)[:500])


if __name__ == "__main__":
    asyncio.run(main())
