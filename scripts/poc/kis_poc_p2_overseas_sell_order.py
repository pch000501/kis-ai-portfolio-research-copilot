"""KIS 모의투자 P2 주문 PoC 스크립트 (해외주식 현금 매도 1건, 나스닥 한정).

kis_poc_p2_overseas_order.py(해외 매수)와 구조가 동일하다 — TR_ID와 SLL_TYPE만 다르다.

- 매도 TR_ID(`VTTT1001U`)는 공식 저장소 내 기계적 치환 로직(`examples_llm/overseas_stock/order
  /order.py`)과는 다른 값이지만, 독립된 세 출처가 전부 일치해 채택했다(2026-08-10):
  ① 같은 파일의 `ord_dvsn` docstring, ② `legacy/Sample01/kis_ovrseastk.py`,
  ③ KIS 공식 모의계좌 Postman 컬렉션("VTTT1001U : 미국 매도 주문"). 실제 실행은 이 스크립트가
  최초이며, 미국 시장 운영시간(한국시간 밤)에만 의미 있는 응답을 받을 수 있다.
- 매도 전이라 반드시 해당 종목을 보유하고 있어야 한다 — 사전에 잔고를 확인한다.
- SLL_TYPE="00"이 매도의 특이 파라미터다(공식 샘플).

실행: scripts/poc/.venv/bin/python scripts/poc/kis_poc_p2_overseas_sell_order.py [종목코드(기본 AAPL)] [수량(기본 1)]
"""
import json
import sys
import time

from kis_poc import (
    ENV_PATH,
    environment_guard,
    inquire_overseas_balance,
    issue_token,
    load_env,
    mask,
    mask_sensitive,
    revoke_token,
    split_account,
)
from kis_poc_p2_order import get_hashkey
from kis_poc_p2_overseas_order import EXCHANGE, QUOTE_EXCHANGE, fetch_overseas_price_value

import requests

HARD_MAX_QTY = 1
HARD_MAX_NOTIONAL_USD = 1_500
CONFIRM_PHRASE = "해외 모의투자 매도 실행합니다"


def submit_overseas_sell_order(base_url, token, app_key, app_secret, cano, prdt_cd, symbol, qty, price):
    order_body = {
        "CANO": cano,
        "ACNT_PRDT_CD": prdt_cd,
        "OVRS_EXCG_CD": EXCHANGE,
        "PDNO": symbol,
        "ORD_QTY": str(qty),
        "OVRS_ORD_UNPR": f"{price:.2f}",
        "CTAC_TLNO": "",
        "MGCO_APTM_ODNO": "",
        "SLL_TYPE": "00",  # 매도 전용 파라미터(공식 샘플) — 매수는 빈 문자열
        "ORD_SVR_DVSN_CD": "0",
        "ORD_DVSN": "00",
    }
    hash_value = get_hashkey(base_url, app_key, app_secret, order_body)
    time.sleep(1.2)

    headers = {
        "content-type": "application/json; charset=utf-8",
        "authorization": f"Bearer {token}",
        "appkey": app_key,
        "appsecret": app_secret,
        "tr_id": "VTTT1001U",  # 나스닥 매도(모의) — 문헌 교차검증 후 이 실행으로 최초 실증
        "custtype": "P",
        "hashkey": hash_value,
    }
    resp = requests.post(
        f"{base_url}/uapi/overseas-stock/v1/trading/order",
        headers=headers,
        json=order_body,
        timeout=10,
    )
    print(f"[해외매도주문:{symbol} x{qty}@{price:.2f}] HTTP {resp.status_code}")
    try:
        result = resp.json()
    except ValueError:
        print(f"[해외매도주문] JSON 파싱 실패: {resp.text[:500]}")
        return
    print(f"[해외매도주문] rt_cd={result.get('rt_cd')} msg_cd={result.get('msg_cd')} msg1={result.get('msg1')}")
    print(json.dumps(mask_sensitive(result), ensure_ascii=False, indent=2)[:2000])


def main():
    symbol = sys.argv[1] if len(sys.argv) > 1 else "AAPL"
    qty = int(sys.argv[2]) if len(sys.argv) > 2 else 1

    if qty > HARD_MAX_QTY:
        raise SystemExit(f"[한도] 수량 {qty}이 PoC 상한({HARD_MAX_QTY})을 초과합니다.")

    env = load_env(ENV_PATH)
    environment_guard(env)

    base_url = env["KIS_VIRTUAL_API_BASE_URL"].rstrip("/")
    app_key = env["KIS_VIRTUAL_APP_KEY"]
    app_secret = env["KIS_VIRTUAL_APP_SECRET"]
    cano, prdt_cd = split_account(env["KIS_VIRTUAL_ACCOUNT_ID"])
    print(f"[ACCOUNT] CANO(masked)={mask(cano)} ACNT_PRDT_CD={prdt_cd}")

    token = issue_token(base_url, app_key, app_secret)
    try:
        print("\n[사전확인] 해외 잔고(보유 종목) 조회 — 매도 전 반드시 보유 확인")
        inquire_overseas_balance(base_url, token, app_key, app_secret, cano, prdt_cd, EXCHANGE, "USD")
        time.sleep(1.2)

        price = fetch_overseas_price_value(base_url, token, app_key, app_secret, symbol)
        notional = price * qty
        print(f"[사전점검] {symbol} 현재가={price:.2f}USD 수량={qty} 예상금액={notional:.2f}USD")
        if notional > HARD_MAX_NOTIONAL_USD:
            raise SystemExit(f"[한도] 예상금액 {notional:.2f}USD가 PoC 상한({HARD_MAX_NOTIONAL_USD}USD)을 초과합니다.")

        print("\n" + "=" * 60)
        print("[확인 필요] 해외(나스닥) 모의투자 계좌에서 실제로 보유 종목을 매도합니다.")
        print(f"  종목={symbol}, 수량={qty}주, 지정가={price:.2f}USD, 예상금액={notional:.2f}USD")
        print("  계속하려면 정확히 아래 문구를 입력하세요:")
        print(f"  {CONFIRM_PHRASE}")
        print("=" * 60)
        typed = input("> ").strip()
        if typed != CONFIRM_PHRASE:
            raise SystemExit("[중단] 확인 문구가 일치하지 않아 매도 주문을 접수하지 않습니다.")

        submit_overseas_sell_order(base_url, token, app_key, app_secret, cano, prdt_cd, symbol, qty, price)
        time.sleep(1.2)

        print("\n[사후확인] 매도 후 해외 잔고조회로 반영 여부를 확인합니다.")
        inquire_overseas_balance(base_url, token, app_key, app_secret, cano, prdt_cd, EXCHANGE, "USD")
    finally:
        revoke_token(base_url, app_key, app_secret, token)


if __name__ == "__main__":
    main()
