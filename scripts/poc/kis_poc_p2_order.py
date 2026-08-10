"""KIS 모의투자 P2 주문 PoC 스크립트 (국내주식 현금 매수 1건).

docs/09-API연동명세서.md 8/9장, docs/07 8장(주문 상태 머신) 대상.
2026-08-07 대화에서 사용자가 P2(실제 모의 주문 제출) 진행을 명시적으로 승인했다.

- 이 스크립트는 실제로 모의투자 계좌에 매수 주문을 접수한다(실전이 아니라 모의, 그러나
  네트워크 호출은 진짜다). 확정된 애플리케이션 코드가 아니라 TR_ID/파라미터를 실증하기
  위한 1회성 PoC다 — src/ 에 편입하지 않는다.
- 수량·금액 상한을 코드에 하드코딩해 실수로 큰 주문이 나가는 것을 막는다.
- 실행 전 대화형 확인(정확한 문구 입력)을 요구한다 — Enter 한 번으로 통과되지 않게 한다.
- 매수 주문(`ORD_DVSN=00`, 지정가)만 다룬다. 매도·정정취소는 범위 밖이다.
- TR_ID(`VTTC0802U`)는 공식 문서/샘플 기준 통용되는 값이나 이 저장소 기준으로는
  아직 실증 전이라 `docs/09`에 `DOCUMENTED`로 남아있다 — 이 스크립트의 목적이 그 실증이다.

실행: scripts/poc/.venv/bin/python scripts/poc/kis_poc_p2_order.py [종목코드(기본 005930)] [수량(기본 1)]
"""
import json
import sys
import time

from kis_poc import (  # 기존 P0 스크립트의 공통 유틸 재사용
    ENV_PATH,
    environment_guard,
    inquire_domestic_balance,
    inquire_domestic_price,
    issue_token,
    load_env,
    mask,
    mask_sensitive,
    revoke_token,
    split_account,
)

import requests

HARD_MAX_QTY = 1
HARD_MAX_NOTIONAL_KRW = 2_000_000
CONFIRM_PHRASE = "모의투자 주문 실행합니다"


def get_hashkey(base_url, app_key, app_secret, body: dict) -> str:
    headers = {
        "content-type": "application/json; charset=utf-8",
        "appkey": app_key,
        "appsecret": app_secret,
    }
    resp = requests.post(f"{base_url}/uapi/hashkey", headers=headers, json=body, timeout=10)
    print(f"[HASHKEY] HTTP {resp.status_code}")
    if resp.status_code != 200:
        raise SystemExit(f"[HASHKEY] 발급 실패: {resp.text[:300]}")
    hash_value = resp.json().get("HASH")
    if not hash_value:
        raise SystemExit(f"[HASHKEY] 응답에 HASH 없음: {resp.text[:300]}")
    return hash_value


def round_to_tick_size(price: int) -> int:
    """KRX 국내주식 호가단위(2023-01 개정 기준)에 맞춰 가격을 반올림한다.
    2026-08-10 PoC에서 지정가 주문이 `msg_cd=40030000 "호가단위 오류"`로 거부된 뒤 추가함 —
    가격만 맞으면 통과한다는 걸 실증하기 위한 최소 반올림이며, 운영 코드의 최종 정책은 아니다."""
    tiers = [
        (2_000, 1),
        (5_000, 5),
        (20_000, 10),
        (50_000, 50),
        (200_000, 100),
        (500_000, 500),
        (float("inf"), 1000),
    ]
    for upper, tick in tiers:
        if price < upper:
            return round(price / tick) * tick
    return price


def fetch_domestic_price_value(base_url, token, app_key, app_secret, symbol: str) -> int:
    """가격 조회 결과에서 정수 현재가만 뽑는다(지정가 주문 단가 산정용)."""
    headers = {
        "content-type": "application/json; charset=utf-8",
        "authorization": f"Bearer {token}",
        "appkey": app_key,
        "appsecret": app_secret,
        "tr_id": "FHKST01010100",
        "custtype": "P",
    }
    resp = requests.get(
        f"{base_url}/uapi/domestic-stock/v1/quotations/inquire-price",
        headers=headers,
        params={"FID_COND_MRKT_DIV_CODE": "J", "FID_INPUT_ISCD": symbol},
        timeout=10,
    )
    body = resp.json()
    price = body.get("output", {}).get("stck_prpr")
    if not price:
        raise SystemExit(f"[가격조회] 현재가를 찾을 수 없음: {json.dumps(body, ensure_ascii=False)[:500]}")
    return int(price)


def submit_domestic_buy_order(base_url, token, app_key, app_secret, cano, prdt_cd, symbol, qty, price):
    order_body = {
        "CANO": cano,
        "ACNT_PRDT_CD": prdt_cd,
        "PDNO": symbol,
        "ORD_DVSN": "00",  # 지정가
        "ORD_QTY": str(qty),
        "ORD_UNPR": str(price),
    }
    hash_value = get_hashkey(base_url, app_key, app_secret, order_body)
    time.sleep(1.2)  # FR-11 초당 거래건수 제한 회피 (EGW00201 재현 방지)

    headers = {
        "content-type": "application/json; charset=utf-8",
        "authorization": f"Bearer {token}",
        "appkey": app_key,
        "appsecret": app_secret,
        "tr_id": "VTTC0802U",  # 모의투자 주식 현금 매수 주문 (공식 샘플 통용값, 이 실행으로 실증)
        "custtype": "P",
        "hashkey": hash_value,
    }
    resp = requests.post(
        f"{base_url}/uapi/domestic-stock/v1/trading/order-cash",
        headers=headers,
        json=order_body,
        timeout=10,
    )
    print(f"[매수주문:{symbol} x{qty}@{price}] HTTP {resp.status_code}")
    try:
        result = resp.json()
    except ValueError:
        print(f"[매수주문] JSON 파싱 실패: {resp.text[:500]}")
        return
    print(f"[매수주문] rt_cd={result.get('rt_cd')} msg_cd={result.get('msg_cd')} msg1={result.get('msg1')}")
    print(json.dumps(mask_sensitive(result), ensure_ascii=False, indent=2)[:2000])


def main():
    symbol = sys.argv[1] if len(sys.argv) > 1 else "005930"
    qty = int(sys.argv[2]) if len(sys.argv) > 2 else 1

    if qty > HARD_MAX_QTY:
        raise SystemExit(f"[한도] 수량 {qty}이 PoC 상한({HARD_MAX_QTY})을 초과합니다. 코드 상수를 의도적으로 바꾸지 않는 한 중단합니다.")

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
        print(f"[확인 필요] 모의투자 계좌에 실제로 매수 주문을 접수합니다.")
        print(f"  종목={symbol}, 수량={qty}주, 지정가={price}원, 예상금액={notional}원")
        print(f"  계속하려면 정확히 아래 문구를 입력하세요:")
        print(f"  {CONFIRM_PHRASE}")
        print("=" * 60)
        typed = input("> ").strip()
        if typed != CONFIRM_PHRASE:
            raise SystemExit("[중단] 확인 문구가 일치하지 않아 주문을 접수하지 않습니다.")

        submit_domestic_buy_order(base_url, token, app_key, app_secret, cano, prdt_cd, symbol, qty, price)
        time.sleep(1.2)

        print("\n[사후확인] 주문 후 잔고조회로 반영 여부를 확인합니다.")
        inquire_domestic_balance(base_url, token, app_key, app_secret, cano, prdt_cd)
    finally:
        revoke_token(base_url, app_key, app_secret, token)


if __name__ == "__main__":
    main()
