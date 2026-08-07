import { z } from "zod";

/**
 * KIS 모의투자 연동에 필요한 환경변수 스키마.
 * 실전(KIS_APP_KEY 등) 변수는 의도적으로 여기에 정의하지 않는다 — 존재 자체를
 * Environment Guard(FR-10)가 검사 대상으로 삼는다.
 */
const KisEnvSchema = z.object({
  KIS_VIRTUAL_APP_KEY: z.string().min(1, "KIS_VIRTUAL_APP_KEY가 비어 있습니다"),
  KIS_VIRTUAL_APP_SECRET: z.string().min(1, "KIS_VIRTUAL_APP_SECRET이 비어 있습니다"),
  KIS_VIRTUAL_ACCOUNT_ID: z
    .string()
    .regex(/^\d{10}$/, "KIS_VIRTUAL_ACCOUNT_ID는 숫자 10자리(계좌 8 + 상품코드 2)여야 합니다"),
  KIS_VIRTUAL_API_BASE_URL: z.string().url(),
  TRADING_ENVIRONMENT: z.literal("virtual", {
    message: "TRADING_ENVIRONMENT는 반드시 'virtual'이어야 합니다",
  }),
});

export type KisEnv = z.infer<typeof KisEnvSchema>;

export interface KisAccount {
  cano: string;
  acntPrdtCd: string;
}

/** 계좌번호 10자리를 8-2 체계로 분리한다(공식 kis_devlp.yaml 구조, docs/05 §3.2). */
export function splitAccount(accountId: string): KisAccount {
  return { cano: accountId.slice(0, 8), acntPrdtCd: accountId.slice(8) };
}

let cachedEnv: KisEnv | null = null;

/**
 * 환경변수를 읽고 스키마를 검증한다. 실패 시 애플리케이션을 시작하지 않는다
 * (PM_GUIDE.md 7.2 "필수 데이터 누락 시 중단").
 */
export function loadKisEnv(): KisEnv {
  if (cachedEnv) return cachedEnv;

  const parsed = KisEnvSchema.safeParse({
    KIS_VIRTUAL_APP_KEY: process.env.KIS_VIRTUAL_APP_KEY,
    KIS_VIRTUAL_APP_SECRET: process.env.KIS_VIRTUAL_APP_SECRET,
    KIS_VIRTUAL_ACCOUNT_ID: process.env.KIS_VIRTUAL_ACCOUNT_ID,
    KIS_VIRTUAL_API_BASE_URL: process.env.KIS_VIRTUAL_API_BASE_URL,
    TRADING_ENVIRONMENT: process.env.TRADING_ENVIRONMENT,
  });

  if (!parsed.success) {
    const issues = parsed.error.issues.map((issue) => issue.message).join("; ");
    throw new Error(`[KIS ENV] 환경변수 검증 실패: ${issues}`);
  }

  cachedEnv = parsed.data;
  return cachedEnv;
}
