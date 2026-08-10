import type { z } from "zod";
import { assertAllowedTrId, assertVirtualEnvironment } from "./environment-guard";
import { loadKisEnv, type KisEnv } from "./env";
import { throttleKisCall } from "./rate-limiter";
import { getAccessToken } from "./token-manager";

export class KisApiError extends Error {
  constructor(
    message: string,
    public readonly trId: string,
    public readonly rtCd?: string,
  ) {
    super(message);
  }
}

/** rt_cd만 우선 확인하기 위한 최소 스키마 (docs/09 §1.4 공통 오류 파싱). */
function readEnvelope(body: unknown): { rt_cd?: unknown; msg1?: unknown } {
  return typeof body === "object" && body !== null ? (body as Record<string, unknown>) : {};
}

/**
 * 모든 KIS REST 호출의 유일한 경로 (docs/07 §2 신뢰 경계).
 * Environment Guard → Rate Limit → 토큰 → 호출 → rt_cd 확인 → zod 검증 순서를 강제한다.
 */
export async function callKis<Schema extends z.ZodType>(
  trId: string,
  path: string,
  params: Record<string, string>,
  schema: Schema,
  envOverride?: KisEnv,
): Promise<z.infer<Schema>> {
  const env = envOverride ?? loadKisEnv();
  assertVirtualEnvironment(env);
  assertAllowedTrId(trId);

  const token = await getAccessToken(env);

  const url = new URL(path, env.KIS_VIRTUAL_API_BASE_URL);
  for (const [key, value] of Object.entries(params)) {
    url.searchParams.set(key, value);
  }

  const body = await throttleKisCall(async () => {
    const resp = await fetch(url, {
      method: "GET",
      headers: {
        "content-type": "application/json; charset=utf-8",
        authorization: `Bearer ${token}`,
        appkey: env.KIS_VIRTUAL_APP_KEY,
        appsecret: env.KIS_VIRTUAL_APP_SECRET,
        tr_id: trId,
        custtype: "P",
      },
    });
    if (!resp.ok) {
      throw new KisApiError(`HTTP ${resp.status}`, trId);
    }
    return resp.json();
  });

  const envelope = readEnvelope(body);
  if (envelope.rt_cd !== "0") {
    const msg = typeof envelope.msg1 === "string" ? envelope.msg1.trim() : "알 수 없는 오류";
    throw new KisApiError(msg, trId, typeof envelope.rt_cd === "string" ? envelope.rt_cd : undefined);
  }

  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    throw new KisApiError(`응답 스키마 검증 실패: ${parsed.error.issues.map((i) => i.message).join("; ")}`, trId);
  }
  return parsed.data;
}

async function fetchHashkey(env: KisEnv, body: Record<string, string>): Promise<string> {
  const resp = await fetch(new URL("/uapi/hashkey", env.KIS_VIRTUAL_API_BASE_URL), {
    method: "POST",
    headers: {
      "content-type": "application/json; charset=utf-8",
      appkey: env.KIS_VIRTUAL_APP_KEY,
      appsecret: env.KIS_VIRTUAL_APP_SECRET,
    },
    body: JSON.stringify(body),
  });
  if (!resp.ok) {
    throw new KisApiError(`해시키 발급 실패: HTTP ${resp.status}`, "hashkey");
  }
  const data = (await resp.json()) as { HASH?: string };
  if (!data.HASH) {
    throw new KisApiError("해시키 응답에 HASH 없음", "hashkey");
  }
  return data.HASH;
}

/**
 * 주문류 POST 호출 전용 경로(docs/07 §2 신뢰 경계는 callKis와 동일하게 유지).
 * GET+쿼리파라미터인 callKis와 달리 POST+JSON 본문 + 해시키 발급이 필요해 분리했다.
 * 해시키 발급 직후 주문 호출까지 최소 1.2초 간격이 필요함이 PoC로 확인됐다
 * (scripts/poc/kis_poc_p2_order.py, EGW00201 초당거래건수초과 재현) — throttleKisCall이
 * 이 호출 자체는 감싸지만 해시키 발급까지는 감싸지 않으므로 호출자가 필요시 추가 대기한다.
 */
export async function callKisOrder<Schema extends z.ZodType>(
  trId: string,
  path: string,
  body: Record<string, string>,
  schema: Schema,
  envOverride?: KisEnv,
): Promise<z.infer<Schema>> {
  const env = envOverride ?? loadKisEnv();
  assertVirtualEnvironment(env);
  assertAllowedTrId(trId);

  const token = await getAccessToken(env);
  const hashkey = await fetchHashkey(env, body);

  const responseBody = await throttleKisCall(async () => {
    const resp = await fetch(new URL(path, env.KIS_VIRTUAL_API_BASE_URL), {
      method: "POST",
      headers: {
        "content-type": "application/json; charset=utf-8",
        authorization: `Bearer ${token}`,
        appkey: env.KIS_VIRTUAL_APP_KEY,
        appsecret: env.KIS_VIRTUAL_APP_SECRET,
        tr_id: trId,
        custtype: "P",
        hashkey,
      },
      body: JSON.stringify(body),
    });
    if (!resp.ok) {
      throw new KisApiError(`HTTP ${resp.status}`, trId);
    }
    return resp.json();
  });

  const envelope = readEnvelope(responseBody);
  if (envelope.rt_cd !== "0") {
    const msg = typeof envelope.msg1 === "string" ? envelope.msg1.trim() : "알 수 없는 오류";
    throw new KisApiError(msg, trId, typeof envelope.rt_cd === "string" ? envelope.rt_cd : undefined);
  }

  const parsed = schema.safeParse(responseBody);
  if (!parsed.success) {
    throw new KisApiError(`응답 스키마 검증 실패: ${parsed.error.issues.map((i) => i.message).join("; ")}`, trId);
  }
  return parsed.data;
}
