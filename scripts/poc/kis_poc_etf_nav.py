"""KIS ETF NAV 비교추이 조회 PoC (시세-NAV 괴리율 확인).

docs/09-API연동명세서.md 대상 확장 — ETF 시세(inquire-price)와 NAV를 함께
반환하는 전용 API(NAV 비교추이(종목))를 실증한다. 조회 전용이며 주문 관련
엔드포인트는 호출하지 않는다(kis_poc.py와 동일한 안전 범위).

TR_ID FHPST02440000, 엔드포인트 /uapi/etfetn/v1/quotations/nav-comparison-trend
(공식 샘플: koreainvestment/open-trading-api examples_llm/etfetn/nav_comparison_trend).
공식 샘플이 KODEX 200(069500)을 테스트 종목으로 사용하는 것과 동일하게 이 프로젝트의
ETF 후보(069500, 148070)로 검증한다.

실행: scripts/poc/.venv/bin/python scripts/poc/kis_poc_etf_nav.py [종목코드...]
"""
import json
import sys
import time

from kis_poc import ENV_PATH, environment_guard, issue_token, load_env, revoke_token

import requests


def inquire_nav_comparison_trend(base_url, token, app_key, app_secret, symbol: str):
    headers = {
        "content-type": "application/json; charset=utf-8",
        "authorization": f"Bearer {token}",
        "appkey": app_key,
        "appsecret": app_secret,
        "tr_id": "FHPST02440000",  # NAV 비교추이(종목), 공식 샘플 기준 (모의 지원 여부 이 실행으로 실증)
        "custtype": "P",
    }
    params = {"FID_COND_MRKT_DIV_CODE": "J", "FID_INPUT_ISCD": symbol}
    resp = requests.get(
        f"{base_url}/uapi/etfetn/v1/quotations/nav-comparison-trend",
        headers=headers,
        params=params,
        timeout=10,
    )
    print(f"[NAV비교추이:{symbol}] HTTP {resp.status_code}")
    try:
        body = resp.json()
    except ValueError:
        print(f"[NAV비교추이:{symbol}] JSON 파싱 실패: {resp.text[:300]}")
        return
    print(f"[NAV비교추이:{symbol}] rt_cd={body.get('rt_cd')} msg_cd={body.get('msg_cd')} msg1={body.get('msg1')}")

    output1 = body.get("output1", {})
    output2 = body.get("output2", {})
    price = output1.get("stck_prpr")
    nav = output2.get("nav")
    if price and nav:
        try:
            price_f, nav_f = float(price), float(nav)
            premium_pct = (price_f - nav_f) / nav_f * 100 if nav_f else None
            print(
                f"[NAV비교추이:{symbol}] 시장가={price_f} NAV={nav_f} "
                f"괴리율={premium_pct:.4f}%" if premium_pct is not None else "괴리율 계산 불가(NAV=0)"
            )
        except (TypeError, ValueError):
            pass
    print(json.dumps(body, ensure_ascii=False, indent=2)[:2000])


def safe_call(label, func, *args, **kwargs):
    try:
        func(*args, **kwargs)
    except Exception as exc:  # noqa: BLE001 - PoC 관찰 목적
        print(f"[실패] {label}: {exc!r}")


def main():
    symbols = sys.argv[1:] if len(sys.argv) > 1 else ["069500", "148070"]

    env = load_env(ENV_PATH)
    environment_guard(env)

    base_url = env["KIS_VIRTUAL_API_BASE_URL"].rstrip("/")
    app_key = env["KIS_VIRTUAL_APP_KEY"]
    app_secret = env["KIS_VIRTUAL_APP_SECRET"]

    token = issue_token(base_url, app_key, app_secret)
    try:
        for symbol in symbols:
            safe_call(f"NAV비교추이:{symbol}", inquire_nav_comparison_trend, base_url, token, app_key, app_secret, symbol)
            time.sleep(1.2)
    finally:
        revoke_token(base_url, app_key, app_secret, token)


if __name__ == "__main__":
    main()
