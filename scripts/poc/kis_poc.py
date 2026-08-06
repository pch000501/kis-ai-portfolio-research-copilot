"""KIS 모의투자 조회 전용 PoC 스크립트.

docs/06-조회전용-PoC-계획.md 14장 승인 범위(P0)에 한정한다.
- 조회(잔고, 현재가)만 수행하며 주문 관련 엔드포인트는 호출하지 않는다.
- 인증정보, 접근토큰 원문, 전체 계좌번호는 출력하지 않는다(마스킹 처리).
- 이 스크립트는 PoC 전용이며 애플리케이션 코드가 아니다. src/ 에 편입하지 않는다.
- 조회에 사용하는 종목코드는 연결 확인용 예시일 뿐 투자 종목 결정이 아니다.

실행: scripts/poc/.venv/bin/python scripts/poc/kis_poc.py [종목코드]
"""
import json
import sys
import time
from pathlib import Path

import requests

REPO_ROOT = Path(__file__).resolve().parents[2]
ENV_PATH = REPO_ROOT / ".env"

REQUIRED_KEYS = [
    "KIS_VIRTUAL_APP_KEY",
    "KIS_VIRTUAL_APP_SECRET",
    "KIS_VIRTUAL_ACCOUNT_ID",
    "KIS_VIRTUAL_API_BASE_URL",
    "TRADING_ENVIRONMENT",
]


def load_env(path: Path) -> dict:
    if not path.exists():
        raise SystemExit(f"[ENV] .env 파일이 없습니다: {path}")
    values = {}
    for line in path.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, _, value = line.partition("=")
        values[key.strip()] = value.strip()
    return values


def mask(value: str, keep: int = 4, max_stars: int = 8) -> str:
    if not value:
        return "(empty)"
    if len(value) <= keep:
        return "*" * len(value)
    return "*" * min(len(value) - keep, max_stars) + value[-keep:]


def environment_guard(env: dict) -> None:
    """FR-10 Environment Guard: 모의 환경만 구조적으로 허용한다."""
    missing = [k for k in REQUIRED_KEYS if not env.get(k)]
    if missing:
        raise SystemExit(f"[GUARD] 필수 변수 누락: {missing}")

    if env["TRADING_ENVIRONMENT"] != "virtual":
        raise SystemExit(
            f"[GUARD] TRADING_ENVIRONMENT가 virtual이 아닙니다: {env['TRADING_ENVIRONMENT']}"
        )

    base_url = env["KIS_VIRTUAL_API_BASE_URL"]
    if "vts" not in base_url:
        raise SystemExit(f"[GUARD] 모의(vts) 도메인으로 보이지 않아 중단합니다: {base_url}")
    if "openapi.koreainvestment.com:9443" in base_url:
        raise SystemExit("[GUARD] 실전 Domain으로 의심되는 URL이라 중단합니다.")

    suspicious = [
        k
        for k, v in env.items()
        if v and ("REAL" in k.upper() or "PROD" in k.upper()) and "VIRTUAL" not in k.upper()
    ]
    if suspicious:
        raise SystemExit(f"[GUARD] 실전 관련 변수 감지, 중단합니다: {suspicious}")

    print(f"[GUARD] 통과 — base_url={base_url}, environment={env['TRADING_ENVIRONMENT']}")


def split_account(account_id: str) -> tuple[str, str]:
    account_id = account_id.replace("-", "").strip()
    if len(account_id) != 10 or not account_id.isdigit():
        raise SystemExit(
            "[ACCOUNT] KIS_VIRTUAL_ACCOUNT_ID 형식이 예상과 다릅니다. "
            "숫자 10자리(앞 8자리 종합계좌번호 + 뒤 2자리 상품코드)를 기대합니다."
        )
    return account_id[:8], account_id[8:]


def issue_token(base_url: str, app_key: str, app_secret: str) -> str:
    resp = requests.post(
        f"{base_url}/oauth2/tokenP",
        json={"grant_type": "client_credentials", "appkey": app_key, "appsecret": app_secret},
        timeout=10,
    )
    print(f"[TOKEN] 발급 요청 HTTP {resp.status_code}")
    if resp.status_code != 200:
        raise SystemExit(f"[TOKEN] 발급 실패: {resp.text[:300]}")
    body = resp.json()
    token = body.get("access_token")
    if not token:
        raise SystemExit(f"[TOKEN] 응답에 access_token 없음: {list(body.keys())}")
    print(f"[TOKEN] 발급 성공 (masked)={mask(token)} expires_in={body.get('expires_in')}")
    return token


def revoke_token(base_url: str, app_key: str, app_secret: str, token: str) -> None:
    resp = requests.post(
        f"{base_url}/oauth2/revokeP",
        json={"appkey": app_key, "appsecret": app_secret, "token": token},
        timeout=10,
    )
    print(f"[TOKEN] 폐기 요청 HTTP {resp.status_code}")


def mask_sensitive(obj):
    sensitive_keys = {"cano", "acnt_prdt_cd", "CANO", "ACNT_PRDT_CD"}
    if isinstance(obj, dict):
        return {
            k: (mask(str(v)) if k in sensitive_keys else mask_sensitive(v))
            for k, v in obj.items()
        }
    if isinstance(obj, list):
        return [mask_sensitive(v) for v in obj]
    return obj


def inquire_domestic_balance(base_url, token, app_key, app_secret, cano, prdt_cd):
    headers = {
        "content-type": "application/json; charset=utf-8",
        "authorization": f"Bearer {token}",
        "appkey": app_key,
        "appsecret": app_secret,
        "tr_id": "VTTC8434R",  # 모의투자 주식잔고조회 (docs/05 CONFIRMED)
        "custtype": "P",
    }
    params = {
        "CANO": cano,
        "ACNT_PRDT_CD": prdt_cd,
        "AFHR_FLPR_YN": "N",
        "OFL_YN": "",
        "INQR_DVSN": "02",
        "UNPR_DVSN": "01",
        "FUND_STTL_ICLD_YN": "N",
        "FNCG_AMT_AUTO_RDPT_YN": "N",
        "PRCS_DVSN": "01",
        "CTX_AREA_FK100": "",
        "CTX_AREA_NK100": "",
    }
    resp = requests.get(
        f"{base_url}/uapi/domestic-stock/v1/trading/inquire-balance",
        headers=headers,
        params=params,
        timeout=10,
    )
    print(f"[국내 잔고조회] HTTP {resp.status_code}")
    try:
        body = resp.json()
    except ValueError:
        print(f"[국내 잔고조회] JSON 파싱 실패: {resp.text[:300]}")
        return
    print(f"[국내 잔고조회] rt_cd={body.get('rt_cd')} msg_cd={body.get('msg_cd')} msg1={body.get('msg1')}")
    print(json.dumps(mask_sensitive(body), ensure_ascii=False, indent=2)[:4000])


def inquire_domestic_price(base_url, token, app_key, app_secret, symbol: str):
    headers = {
        "content-type": "application/json; charset=utf-8",
        "authorization": f"Bearer {token}",
        "appkey": app_key,
        "appsecret": app_secret,
        "tr_id": "FHKST01010100",  # 주식현재가 시세 (실전/모의 공통 TR_ID, docs/05)
        "custtype": "P",
    }
    params = {"FID_COND_MRKT_DIV_CODE": "J", "FID_INPUT_ISCD": symbol}
    resp = requests.get(
        f"{base_url}/uapi/domestic-stock/v1/quotations/inquire-price",
        headers=headers,
        params=params,
        timeout=10,
    )
    print(f"[국내 현재가:{symbol}] HTTP {resp.status_code}")
    try:
        body = resp.json()
    except ValueError:
        print(f"[국내 현재가:{symbol}] JSON 파싱 실패: {resp.text[:300]}")
        return
    print(f"[국내 현재가:{symbol}] rt_cd={body.get('rt_cd')} msg1={body.get('msg1')}")
    print(json.dumps(body, ensure_ascii=False, indent=2)[:4000])


def inquire_domestic_daily_chart(base_url, token, app_key, app_secret, symbol: str):
    today = time.strftime("%Y%m%d")
    start = time.strftime("%Y%m%d", time.localtime(time.time() - 30 * 86400))
    headers = {
        "content-type": "application/json; charset=utf-8",
        "authorization": f"Bearer {token}",
        "appkey": app_key,
        "appsecret": app_secret,
        "tr_id": "FHKST03010100",  # 국내주식 기간별시세(일봉), 실전/모의 공통 (docs/05 CONFIRMED)
        "custtype": "P",
    }
    params = {
        "FID_COND_MRKT_DIV_CODE": "J",
        "FID_INPUT_ISCD": symbol,
        "FID_INPUT_DATE_1": start,
        "FID_INPUT_DATE_2": today,
        "FID_PERIOD_DIV_CODE": "D",
        "FID_ORG_ADJ_PRC": "1",
    }
    resp = requests.get(
        f"{base_url}/uapi/domestic-stock/v1/quotations/inquire-daily-itemchartprice",
        headers=headers,
        params=params,
        timeout=10,
    )
    print(f"[국내 일봉:{symbol}] HTTP {resp.status_code}")
    body = resp.json()
    rows = body.get("output2", [])
    print(f"[국내 일봉:{symbol}] rt_cd={body.get('rt_cd')} msg1={body.get('msg1')} 반환건수={len(rows)}")
    if rows:
        print(f"[국내 일봉:{symbol}] 최신 1건 필드: {json.dumps(rows[0], ensure_ascii=False)}")


def inquire_overseas_price(base_url, token, app_key, app_secret, exchange: str, symbol: str):
    headers = {
        "content-type": "application/json; charset=utf-8",
        "authorization": f"Bearer {token}",
        "appkey": app_key,
        "appsecret": app_secret,
        "tr_id": "HHDFS00000300",  # 해외주식 현재가, 실전/모의 공통 (docs/05 CONFIRMED)
        "custtype": "P",
    }
    params = {"AUTH": "", "EXCD": exchange, "SYMB": symbol}
    resp = requests.get(
        f"{base_url}/uapi/overseas-price/v1/quotations/price",
        headers=headers,
        params=params,
        timeout=10,
    )
    print(f"[해외 현재가:{exchange}/{symbol}] HTTP {resp.status_code}")
    body = resp.json()
    print(f"[해외 현재가:{exchange}/{symbol}] rt_cd={body.get('rt_cd')} msg1={body.get('msg1')}")
    print(json.dumps(body, ensure_ascii=False, indent=2)[:3000])


def inquire_overseas_daily_chart(base_url, token, app_key, app_secret, symbol: str):
    """symbol: 순수 티커(예: AAPL). 공식 예제(examples_llm/overseas_stock/inquire_daily_chartprice)
    기준으로, D+거래소코드 접두사(rsym 형식)가 아닌 원 종목코드를 그대로 사용해야 한다.
    단, 공식 문서상 이 API는 다우30/나스닥100/S&P500 구성종목만 지원한다(그 외는 별도 API 필요)."""
    today = time.strftime("%Y%m%d")
    start = time.strftime("%Y%m%d", time.localtime(time.time() - 30 * 86400))
    headers = {
        "content-type": "application/json; charset=utf-8",
        "authorization": f"Bearer {token}",
        "appkey": app_key,
        "appsecret": app_secret,
        "tr_id": "FHKST03030100",  # 해외주식 종목/지수/환율기간별시세(일), 실전/모의 공통 (docs/05 CONFIRMED)
        "custtype": "P",
    }
    params = {
        "FID_COND_MRKT_DIV_CODE": "N",
        "FID_INPUT_ISCD": symbol,
        "FID_INPUT_DATE_1": start,
        "FID_INPUT_DATE_2": today,
        "FID_PERIOD_DIV_CODE": "D",
    }
    resp = requests.get(
        f"{base_url}/uapi/overseas-price/v1/quotations/inquire-daily-chartprice",
        headers=headers,
        params=params,
        timeout=10,
    )
    print(f"[해외 일봉:{symbol}] HTTP {resp.status_code}")
    body = resp.json()
    rows = body.get("output2", [])
    print(f"[해외 일봉:{symbol}] rt_cd={body.get('rt_cd')} msg1={body.get('msg1')} 반환건수={len(rows)}")
    if rows:
        print(f"[해외 일봉:{symbol}] 최신 1건 필드: {json.dumps(rows[0], ensure_ascii=False)}")


def inquire_overseas_balance(base_url, token, app_key, app_secret, cano, prdt_cd, exchange: str, currency: str):
    headers = {
        "content-type": "application/json; charset=utf-8",
        "authorization": f"Bearer {token}",
        "appkey": app_key,
        "appsecret": app_secret,
        "tr_id": "VTTS3012R",  # 모의투자 해외주식 잔고조회 (docs/05 CONFIRMED)
        "custtype": "P",
    }
    params = {
        "CANO": cano,
        "ACNT_PRDT_CD": prdt_cd,
        "OVRS_EXCG_CD": exchange,
        "TR_CRCY_CD": currency,
        "CTX_AREA_FK200": "",
        "CTX_AREA_NK200": "",
    }
    resp = requests.get(
        f"{base_url}/uapi/overseas-stock/v1/trading/inquire-balance",
        headers=headers,
        params=params,
        timeout=10,
    )
    print(f"[해외 잔고조회:{exchange}/{currency}] HTTP {resp.status_code}")
    body = resp.json()
    print(f"[해외 잔고조회:{exchange}/{currency}] rt_cd={body.get('rt_cd')} msg_cd={body.get('msg_cd')} msg1={body.get('msg1')}")
    print(json.dumps(mask_sensitive(body), ensure_ascii=False, indent=2)[:4000])


def safe_call(label: str, func, *args, **kwargs) -> None:
    """개별 조회 실패가 나머지 PoC 항목을 막지 않도록 격리한다 (FR-01 부분 성공 원칙)."""
    try:
        func(*args, **kwargs)
    except Exception as exc:  # noqa: BLE001 - PoC 관찰 목적, 실패도 결과로 기록
        print(f"[실패] {label}: {exc!r}")


def main():
    symbol = sys.argv[1] if len(sys.argv) > 1 else "005930"  # 연결 확인용 예시 종목(삼성전자), 투자 대상 결정 아님
    overseas_exchange = sys.argv[2] if len(sys.argv) > 2 else "NAS"  # 시세용 거래소 코드 (FR-12 대상)
    overseas_balance_exchange = sys.argv[3] if len(sys.argv) > 3 else "NASD"  # 잔고·주문용 거래소 코드
    overseas_symbol = sys.argv[4] if len(sys.argv) > 4 else "AAPL"  # 연결 확인용 예시 종목, 투자 대상 결정 아님

    env = load_env(ENV_PATH)
    environment_guard(env)

    base_url = env["KIS_VIRTUAL_API_BASE_URL"].rstrip("/")
    app_key = env["KIS_VIRTUAL_APP_KEY"]
    app_secret = env["KIS_VIRTUAL_APP_SECRET"]
    cano, prdt_cd = split_account(env["KIS_VIRTUAL_ACCOUNT_ID"])
    print(f"[ACCOUNT] CANO(masked)={mask(cano)} ACNT_PRDT_CD={prdt_cd}")

    token = issue_token(base_url, app_key, app_secret)
    try:
        safe_call("국내 잔고조회", inquire_domestic_balance, base_url, token, app_key, app_secret, cano, prdt_cd)
        time.sleep(1.1)
        safe_call("국내 현재가", inquire_domestic_price, base_url, token, app_key, app_secret, symbol)
        time.sleep(1.1)
        safe_call("국내 일봉", inquire_domestic_daily_chart, base_url, token, app_key, app_secret, symbol)
        time.sleep(1.1)
        safe_call(
            "해외 현재가",
            inquire_overseas_price,
            base_url, token, app_key, app_secret, overseas_exchange, overseas_symbol,
        )
        time.sleep(1.1)
        safe_call(
            "해외 일봉",
            inquire_overseas_daily_chart,
            base_url, token, app_key, app_secret, overseas_symbol,
        )
        time.sleep(1.1)
        safe_call(
            "해외 잔고조회",
            inquire_overseas_balance,
            base_url, token, app_key, app_secret, cano, prdt_cd, overseas_balance_exchange, "USD",
        )
    finally:
        revoke_token(base_url, app_key, app_secret, token)


if __name__ == "__main__":
    main()
