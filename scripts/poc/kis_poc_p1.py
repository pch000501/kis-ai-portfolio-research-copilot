"""KIS 모의투자 P1 조회 PoC 스크립트 (주문가능금액, 휴장·시장상태).

docs/06-조회전용-PoC-계획.md 14장 승인 범위(P1)에 한정한다.
- 조회만 수행하며 주문 관련 엔드포인트는 호출하지 않는다.
- 인증정보, 접근토큰 원문, 전체 계좌번호는 출력하지 않는다(마스킹 처리).
- 국내휴장일조회(chk-holiday)는 공식 문서가 "원장서비스 연관, 1일 1회 권장"이라고
  명시하므로 이 스크립트는 실행당 정확히 1회만 호출한다.

실행: scripts/poc/.venv/bin/python scripts/poc/kis_poc_p1.py
"""
import json
import time

from kis_poc import (  # 기존 P0 스크립트의 공통 유틸 재사용
    ENV_PATH,
    environment_guard,
    issue_token,
    load_env,
    mask,
    mask_sensitive,
    revoke_token,
    split_account,
)

import requests


def inquire_domestic_psbl_order(base_url, token, app_key, app_secret, cano, prdt_cd, symbol):
    headers = {
        "content-type": "application/json; charset=utf-8",
        "authorization": f"Bearer {token}",
        "appkey": app_key,
        "appsecret": app_secret,
        "tr_id": "VTTC8908R",  # 모의 매수가능조회 (공식 샘플 확인)
        "custtype": "P",
    }
    params = {
        "CANO": cano,
        "ACNT_PRDT_CD": prdt_cd,
        "PDNO": symbol,
        "ORD_UNPR": "0",
        "ORD_DVSN": "01",  # 시장가
        "CMA_EVLU_AMT_ICLD_YN": "N",
        "OVRS_ICLD_YN": "N",
    }
    resp = requests.get(
        f"{base_url}/uapi/domestic-stock/v1/trading/inquire-psbl-order",
        headers=headers, params=params, timeout=10,
    )
    print(f"[국내 매수가능조회:{symbol}] HTTP {resp.status_code}")
    body = resp.json()
    print(f"[국내 매수가능조회:{symbol}] rt_cd={body.get('rt_cd')} msg_cd={body.get('msg_cd')} msg1={body.get('msg1')}")
    print(json.dumps(mask_sensitive(body), ensure_ascii=False)[:1500])


def inquire_domestic_psbl_sell(base_url, token, app_key, app_secret, cano, prdt_cd, symbol):
    headers = {
        "content-type": "application/json; charset=utf-8",
        "authorization": f"Bearer {token}",
        "appkey": app_key,
        "appsecret": app_secret,
        "tr_id": "TTTC8408R",  # 공식 샘플에 env_dv 분기 없음 — 모의 지원 여부 실증 목적
        "custtype": "P",
    }
    params = {"CANO": cano, "ACNT_PRDT_CD": prdt_cd, "PDNO": symbol}
    resp = requests.get(
        f"{base_url}/uapi/domestic-stock/v1/trading/inquire-psbl-sell",
        headers=headers, params=params, timeout=10,
    )
    print(f"[국내 매도가능수량조회:{symbol}] HTTP {resp.status_code}")
    body = resp.json()
    print(f"[국내 매도가능수량조회:{symbol}] rt_cd={body.get('rt_cd')} msg_cd={body.get('msg_cd')} msg1={body.get('msg1')}")
    print(json.dumps(mask_sensitive(body), ensure_ascii=False)[:1000])


def inquire_domestic_holiday(base_url, token, app_key, app_secret):
    """주의: 원장서비스 연관 API. 이 함수는 실행당 1회만 호출해야 한다."""
    headers = {
        "content-type": "application/json; charset=utf-8",
        "authorization": f"Bearer {token}",
        "appkey": app_key,
        "appsecret": app_secret,
        "tr_id": "CTCA0903R",  # 국내휴장일조회
        "custtype": "P",
    }
    today = time.strftime("%Y%m%d")
    params = {"BASS_DT": today, "CTX_AREA_FK": "", "CTX_AREA_NK": ""}
    resp = requests.get(
        f"{base_url}/uapi/domestic-stock/v1/quotations/chk-holiday",
        headers=headers, params=params, timeout=10,
    )
    print(f"[국내 휴장일조회:{today}] HTTP {resp.status_code}")
    body = resp.json()
    print(f"[국내 휴장일조회] rt_cd={body.get('rt_cd')} msg1={body.get('msg1')}")
    rows = body.get("output", [])
    if rows:
        print(f"[국내 휴장일조회] 오늘 필드: {json.dumps(rows[0], ensure_ascii=False)}")


def inquire_overseas_psamount(base_url, token, app_key, app_secret, cano, prdt_cd, exchange, symbol, price):
    headers = {
        "content-type": "application/json; charset=utf-8",
        "authorization": f"Bearer {token}",
        "appkey": app_key,
        "appsecret": app_secret,
        "tr_id": "VTTS3007R",  # 모의 해외주식 매수가능금액조회 (docs/05 CONFIRMED, 공식 샘플 재확인)
        "custtype": "P",
    }
    params = {
        "CANO": cano,
        "ACNT_PRDT_CD": prdt_cd,
        "OVRS_EXCG_CD": exchange,
        "OVRS_ORD_UNPR": price,
        "ITEM_CD": symbol,
    }
    resp = requests.get(
        f"{base_url}/uapi/overseas-stock/v1/trading/inquire-psamount",
        headers=headers, params=params, timeout=10,
    )
    print(f"[해외 매수가능금액조회:{exchange}/{symbol}] HTTP {resp.status_code}")
    body = resp.json()
    print(f"[해외 매수가능금액조회] rt_cd={body.get('rt_cd')} msg_cd={body.get('msg_cd')} msg1={body.get('msg1')}")
    print(json.dumps(mask_sensitive(body), ensure_ascii=False)[:1500])


def inquire_overseas_holiday(base_url, token, app_key, app_secret):
    headers = {
        "content-type": "application/json; charset=utf-8",
        "authorization": f"Bearer {token}",
        "appkey": app_key,
        "appsecret": app_secret,
        "tr_id": "CTOS5011R",  # 해외결제일자조회
        "custtype": "P",
    }
    today = time.strftime("%Y%m%d")
    params = {"TRAD_DT": today, "CTX_AREA_NK": "", "CTX_AREA_FK": ""}
    resp = requests.get(
        f"{base_url}/uapi/overseas-stock/v1/quotations/countries-holiday",
        headers=headers, params=params, timeout=10,
    )
    print(f"[해외 휴장일조회:{today}] HTTP {resp.status_code}")
    body = resp.json()
    print(f"[해외 휴장일조회] rt_cd={body.get('rt_cd')} msg1={body.get('msg1')}")
    rows = body.get("output", [])
    print(f"[해외 휴장일조회] 반환건수={len(rows) if isinstance(rows, list) else '단일'}")
    if rows:
        sample = rows[0] if isinstance(rows, list) else rows
        print(f"[해외 휴장일조회] 예시 필드: {json.dumps(sample, ensure_ascii=False)}")


def safe_call(label, func, *args, **kwargs):
    try:
        func(*args, **kwargs)
    except Exception as exc:  # noqa: BLE001 - PoC 관찰 목적
        print(f"[실패] {label}: {exc!r}")


def main():
    env = load_env(ENV_PATH)
    environment_guard(env)

    base_url = env["KIS_VIRTUAL_API_BASE_URL"].rstrip("/")
    app_key = env["KIS_VIRTUAL_APP_KEY"]
    app_secret = env["KIS_VIRTUAL_APP_SECRET"]
    cano, prdt_cd = split_account(env["KIS_VIRTUAL_ACCOUNT_ID"])
    print(f"[ACCOUNT] CANO(masked)={mask(cano)} ACNT_PRDT_CD={prdt_cd}")

    token = issue_token(base_url, app_key, app_secret)
    try:
        safe_call("국내 매수가능조회", inquire_domestic_psbl_order, base_url, token, app_key, app_secret, cano, prdt_cd, "005930")
        time.sleep(1.2)
        safe_call("국내 매도가능수량조회", inquire_domestic_psbl_sell, base_url, token, app_key, app_secret, cano, prdt_cd, "005930")
        time.sleep(1.2)
        safe_call("국내 휴장일조회(1일 1회 권장, 이번 실행에서 1회만 호출)", inquire_domestic_holiday, base_url, token, app_key, app_secret)
        time.sleep(1.2)
        safe_call("해외 매수가능금액조회", inquire_overseas_psamount, base_url, token, app_key, app_secret, cano, prdt_cd, "NASD", "AAPL", "300.00")
        time.sleep(1.2)
        safe_call("해외 휴장일조회", inquire_overseas_holiday, base_url, token, app_key, app_secret)
    finally:
        revoke_token(base_url, app_key, app_secret, token)


if __name__ == "__main__":
    main()
