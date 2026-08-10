"""KIS 모의투자 P2 주문 PoC 스크립트 (해외주식 현금 매수 1건, 나스닥 한정).

kis_poc_p2_order.py(국내 매수)와 동일한 안전장치 구조를 따른다. 해외주문은 국내와
파라미터·TR_ID 체계가 달라 별도 스크립트로 분리했다.

- TR_ID 확인 근거: koreainvestment/open-trading-api
  examples_llm/overseas_stock/order/order.py 공식 샘플.
  **주의**: 이 공식 샘플 파일 내부에 실제 모순이 있다 — 매도 TR_ID를 코드에서는
  기계적으로 "V" + 실전TR_ID[1:] 로 치환하면 VTTT1006U가 나오지만, 같은 파일의
  ord_dvsn 파라미터 설명 docstring에는 "모의투자 VTTT1001U(미국 매도 주문)"라고
  명시돼 있다. 매수는 이런 불일치가 없다(TTTT1002U → VTTT1002U, 기계적 치환과 문서가
  일치). 이 스크립트는 **매수만** 다룬다 — 매도는 TR_ID가 실증되기 전까지 보류.
- 나스닥/뉴욕/아멕스 그룹(OVRS_EXCG_CD=NASD) 매수 TR_ID: VTTT1002U.
- SLL_TYPE 파라미터가 필요하다는 게 국내와 다른 점 — 매수는 빈 문자열.
- 모의투자에서는 ORD_DVSN="00"(지정가)만 가능(공식 문서).
- 해시키가 공식 샘플에는 주석 처리(비활성)돼 있지만, 국내 주문에서 해시키가 실제로
  필요했던 경험에 따라 이 스크립트는 안전하게 해시키를 포함한다.

실행: scripts/poc/.venv/bin/python scripts/poc/kis_poc_p2_overseas_order.py [종목코드(기본 AAPL)] [수량(기본 1)]
"""
import json
import sys
import time

from kis_poc import (
    ENV_PATH,
    environment_guard,
    inquire_overseas_balance,
    inquire_overseas_price,
    issue_token,
    load_env,
    mask,
    mask_sensitive,
    revoke_token,
    split_account,
)
from kis_poc_p2_order import get_hashkey

import requests

HARD_MAX_QTY = 1
HARD_MAX_NOTIONAL_USD = 1_500
CONFIRM_PHRASE = "해외 모의투자 매수 실행합니다"
EXCHANGE = "NASD"  # 나스닥/뉴욕/아멕스 계좌·주문용 코드 (docs/09 §4 시장코드 이중성)
QUOTE_EXCHANGE = "NAS"  # 시세용 코드


def fetch_overseas_price_value(base_url, token, app_key, app_secret, symbol: str) -> float:
    headers = {
        "content-type": "application/json; charset=utf-8",
        "authorization": f"Bearer {token}",
        "appkey": app_key,
        "appsecret": app_secret,
        "tr_id": "HHDFS00000300",
        "custtype": "P",
    }
    resp = requests.get(
        f"{base_url}/uapi/overseas-price/v1/quotations/price",
        headers=headers,
        params={"AUTH": "", "EXCD": QUOTE_EXCHANGE, "SYMB": symbol},
        timeout=10,
    )
    body = resp.json()
    price = body.get("output", {}).get("last")
    if not price:
        raise SystemExit(f"[가격조회] 현재가를 찾을 수 없음: {json.dumps(body, ensure_ascii=False)[:500]}")
    return float(price)


def submit_overseas_buy_order(base_url, token, app_key, app_secret, cano, prdt_cd, symbol, qty, price):
    order_body = {
        "CANO": cano,
        "ACNT_PRDT_CD": prdt_cd,
        "OVRS_EXCG_CD": EXCHANGE,
        "PDNO": symbol,
        "ORD_QTY": str(qty),
        "OVRS_ORD_UNPR": f"{price:.2f}",
        "CTAC_TLNO": "",
        "MGCO_APTM_ODNO": "",
        "SLL_TYPE": "",  # 매수는 빈 문자열 (매도는 "00" — 공식 샘플)
        "ORD_SVR_DVSN_CD": "0",
        "ORD_DVSN": "00",  # 모의투자는 지정가만 가능
    }
    hash_value = get_hashkey(base_url, app_key, app_secret, order_body)
    time.sleep(1.2)

    headers = {
        "content-type": "application/json; charset=utf-8",
        "authorization": f"Bearer {token}",
        "appkey": app_key,
        "appsecret": app_secret,
        "tr_id": "VTTT1002U",  # 나스닥 매수(모의) — 이 실행으로 최초 실증
        "custtype": "P",
        "hashkey": hash_value,
    }
    resp = requests.post(
        f"{base_url}/uapi/overseas-stock/v1/trading/order",
        headers=headers,
        json=order_body,
        timeout=10,
    )
    print(f"[해외매수주문:{symbol} x{qty}@{price:.2f}] HTTP {resp.status_code}")
    try:
        result = resp.json()
    except ValueError:
        print(f"[해외매수주문] JSON 파싱 실패: {resp.text[:500]}")
        return
    print(f"[해외매수주문] rt_cd={result.get('rt_cd')} msg_cd={result.get('msg_cd')} msg1={result.get('msg1')}")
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
        print("\n[사전확인] 해외 잔고(예수금) 조회")
        inquire_overseas_balance(base_url, token, app_key, app_secret, cano, prdt_cd, EXCHANGE, "USD")
        time.sleep(1.2)

        price = fetch_overseas_price_value(base_url, token, app_key, app_secret, symbol)
        notional = price * qty
        print(f"[사전점검] {symbol} 현재가={price:.2f}USD 수량={qty} 예상금액={notional:.2f}USD")
        if notional > HARD_MAX_NOTIONAL_USD:
            raise SystemExit(f"[한도] 예상금액 {notional:.2f}USD가 PoC 상한({HARD_MAX_NOTIONAL_USD}USD)을 초과합니다.")

        print("\n" + "=" * 60)
        print("[확인 필요] 해외(나스닥) 모의투자 계좌에 실제로 매수 주문을 접수합니다.")
        print(f"  종목={symbol}, 수량={qty}주, 지정가={price:.2f}USD, 예상금액={notional:.2f}USD")
        print("  계속하려면 정확히 아래 문구를 입력하세요:")
        print(f"  {CONFIRM_PHRASE}")
        print("=" * 60)
        typed = input("> ").strip()
        if typed != CONFIRM_PHRASE:
            raise SystemExit("[중단] 확인 문구가 일치하지 않아 주문을 접수하지 않습니다.")

        submit_overseas_buy_order(base_url, token, app_key, app_secret, cano, prdt_cd, symbol, qty, price)
        time.sleep(1.2)

        print("\n[사후확인] 주문 후 해외 잔고조회로 반영 여부를 확인합니다.")
        inquire_overseas_balance(base_url, token, app_key, app_secret, cano, prdt_cd, EXCHANGE, "USD")
    finally:
        revoke_token(base_url, app_key, app_secret, token)


if __name__ == "__main__":
    main()
