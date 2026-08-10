"""KIS 모의투자 P2 주문 PoC 스크립트 (국내주식 현금 매도 1건).

kis_poc_p2_order.py(매수)와 동일한 안전장치·구조를 그대로 따른다 — 매도 TR_ID(`VTTC0801U`)만
실증 대상이 다르다. 매수 스크립트에서 이미 실증된 해시키·호가단위 반올림 유틸을 재사용한다.

- 실제로 모의투자 계좌의 보유 종목을 매도한다(진짜 네트워크 호출). PoC 전용 — src/에 편입하지 않는다.
- 수량·금액 상한, 대화형 확인 문구 요구는 매수 스크립트와 동일하다.
- TR_ID(`VTTC0801U`)는 공식 저장소(koreainvestment/open-trading-api,
  backtester/kis_backtest/providers/kis/constants.py: CASH_SELL_PAPER)에서 확인한 값이며,
  이 저장소 기준으로는 이 실행이 최초 실증이다.

실행: scripts/poc/.venv/bin/python scripts/poc/kis_poc_p2_sell_order.py [종목코드(기본 005930)] [수량(기본 1)]
"""
import json
import sys
import time

from kis_poc import (
    ENV_PATH,
    environment_guard,
    inquire_domestic_balance,
    issue_token,
    load_env,
    mask,
    mask_sensitive,
    revoke_token,
    split_account,
)
from kis_poc_p2_order import fetch_domestic_price_value, get_hashkey, round_to_tick_size

import requests

HARD_MAX_QTY = 1
HARD_MAX_NOTIONAL_KRW = 2_000_000
CONFIRM_PHRASE = "모의투자 매도 실행합니다"


def submit_domestic_sell_order(base_url, token, app_key, app_secret, cano, prdt_cd, symbol, qty, price):
    order_body = {
        "CANO": cano,
        "ACNT_PRDT_CD": prdt_cd,
        "PDNO": symbol,
        "ORD_DVSN": "00",  # 지정가
        "ORD_QTY": str(qty),
        "ORD_UNPR": str(price),
    }
    hash_value = get_hashkey(base_url, app_key, app_secret, order_body)
    time.sleep(1.2)

    headers = {
        "content-type": "application/json; charset=utf-8",
        "authorization": f"Bearer {token}",
        "appkey": app_key,
        "appsecret": app_secret,
        "tr_id": "VTTC0801U",  # 모의투자 주식 현금 매도 주문 — 이 실행으로 최초 실증
        "custtype": "P",
        "hashkey": hash_value,
    }
    resp = requests.post(
        f"{base_url}/uapi/domestic-stock/v1/trading/order-cash",
        headers=headers,
        json=order_body,
        timeout=10,
    )
    print(f"[매도주문:{symbol} x{qty}@{price}] HTTP {resp.status_code}")
    try:
        result = resp.json()
    except ValueError:
        print(f"[매도주문] JSON 파싱 실패: {resp.text[:500]}")
        return
    print(f"[매도주문] rt_cd={result.get('rt_cd')} msg_cd={result.get('msg_cd')} msg1={result.get('msg1')}")
    print(json.dumps(mask_sensitive(result), ensure_ascii=False, indent=2)[:2000])


def main():
    symbol = sys.argv[1] if len(sys.argv) > 1 else "005930"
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
        raw_price = fetch_domestic_price_value(base_url, token, app_key, app_secret, symbol)
        price = round_to_tick_size(raw_price)
        notional = price * qty
        print(f"[사전점검] {symbol} 현재가={raw_price}원 → 호가단위 반올림={price}원 수량={qty} 예상금액={notional}원")
        if notional > HARD_MAX_NOTIONAL_KRW:
            raise SystemExit(f"[한도] 예상금액 {notional}원이 PoC 상한({HARD_MAX_NOTIONAL_KRW}원)을 초과합니다.")

        print("\n" + "=" * 60)
        print("[확인 필요] 모의투자 계좌에서 실제로 보유 종목을 매도합니다.")
        print(f"  종목={symbol}, 수량={qty}주, 지정가={price}원, 예상금액={notional}원")
        print("  계속하려면 정확히 아래 문구를 입력하세요:")
        print(f"  {CONFIRM_PHRASE}")
        print("=" * 60)
        typed = input("> ").strip()
        if typed != CONFIRM_PHRASE:
            raise SystemExit("[중단] 확인 문구가 일치하지 않아 매도 주문을 접수하지 않습니다.")

        submit_domestic_sell_order(base_url, token, app_key, app_secret, cano, prdt_cd, symbol, qty, price)
        time.sleep(1.2)

        print("\n[사후확인] 매도 후 잔고조회로 반영 여부를 확인합니다.")
        inquire_domestic_balance(base_url, token, app_key, app_secret, cano, prdt_cd)
    finally:
        revoke_token(base_url, app_key, app_secret, token)


if __name__ == "__main__":
    main()
