import { z } from "zod";
import type { KisEnv } from "./env";
import { throttleKisCall } from "./rate-limiter";

const TokenResponseSchema = z.object({
  access_token: z.string().min(1),
  expires_in: z.number().optional(),
});

interface CachedToken {
  token: string;
  /** epoch ms. 만료 60초 전에 미리 재발급한다. */
  expiresAt: number;
}

let cached: CachedToken | null = null;
let inFlight: Promise<string> | null = null;

/** 접근토큰을 단일 경로로만 발급·재사용한다(FR-11, docs/07 §6.2). */
export async function getAccessToken(env: KisEnv): Promise<string> {
  if (cached && cached.expiresAt > Date.now()) {
    return cached.token;
  }
  if (inFlight) {
    return inFlight;
  }

  inFlight = throttleKisCall(async () => {
    const resp = await fetch(`${env.KIS_VIRTUAL_API_BASE_URL}/oauth2/tokenP`, {
      method: "POST",
      headers: { "content-type": "application/json; charset=utf-8" },
      body: JSON.stringify({
        grant_type: "client_credentials",
        appkey: env.KIS_VIRTUAL_APP_KEY,
        appsecret: env.KIS_VIRTUAL_APP_SECRET,
      }),
    });

    if (!resp.ok) {
      throw new Error(`[KIS TOKEN] 발급 실패: HTTP ${resp.status}`);
    }
    const parsed = TokenResponseSchema.safeParse(await resp.json());
    if (!parsed.success) {
      throw new Error("[KIS TOKEN] 응답 스키마 검증 실패");
    }

    const ttlSec = parsed.data.expires_in ?? 3600;
    cached = {
      token: parsed.data.access_token,
      expiresAt: Date.now() + Math.max(0, ttlSec - 60) * 1000,
    };
    return cached.token;
  }).finally(() => {
    inFlight = null;
  });

  return inFlight;
}

/** 세션 종료 시 토큰을 폐기한다(scripts/poc 관례와 동일). */
export async function revokeAccessToken(env: KisEnv): Promise<void> {
  if (!cached) return;
  const token = cached.token;
  cached = null;

  await throttleKisCall(() =>
    fetch(`${env.KIS_VIRTUAL_API_BASE_URL}/oauth2/revokeP`, {
      method: "POST",
      headers: { "content-type": "application/json; charset=utf-8" },
      body: JSON.stringify({
        appkey: env.KIS_VIRTUAL_APP_KEY,
        appsecret: env.KIS_VIRTUAL_APP_SECRET,
        token,
      }),
    }),
  );
}
