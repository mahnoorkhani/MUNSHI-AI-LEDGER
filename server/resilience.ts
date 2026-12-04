import { classifyGeminiError } from '../src/lib/geminiErrors';
import {
  GEMINI_MODEL_CHAIN,
  SERVER_GEMINI_CONFIG,
  type GeminiModelConfig,
} from './geminiConfig';

export interface TtlCacheEntry<T> {
  value: T;
  expiresAtMs: number;
}

export class TtlCache<T> {
  private readonly store = new Map<string, TtlCacheEntry<T>>();
  private readonly ttlMs: number;
  private readonly nowFn: () => number;

  constructor(ttlMs = SERVER_GEMINI_CONFIG.textCacheTtlMs, nowFn = () => Date.now()) {
    this.ttlMs = ttlMs;
    this.nowFn = nowFn;
  }

  get(key: string): T | null {
    const entry = this.store.get(key);
    if (!entry) return null;
    if (this.nowFn() >= entry.expiresAtMs) {
      this.store.delete(key);
      return null;
    }
    return entry.value;
  }

  set(key: string, value: T): void {
    const now = this.nowFn();
    this.store.set(key, { value, expiresAtMs: now + this.ttlMs });
    if (this.store.size > 500) {
      for (const [k, v] of this.store.entries()) {
        if (now >= v.expiresAtMs) this.store.delete(k);
      }
    }
  }

  clear(): void {
    this.store.clear();
  }
}

export class InFlightDeduplicator {
  private readonly pending = new Map<string, Promise<unknown>>();

  run<T>(key: string, fn: () => Promise<T>): { promise: Promise<T>; deduplicated: boolean } {
    const existing = this.pending.get(key) as Promise<T> | undefined;
    if (existing) {
      return { promise: existing, deduplicated: true };
    }
    const created = fn().finally(() => {
      if (this.pending.get(key) === created) {
        this.pending.delete(key);
      }
    });
    this.pending.set(key, created);
    return { promise: created, deduplicated: false };
  }
}

export interface RateLimitCheckResult {
  allowed: boolean;
  retryAfterSeconds: number;
  remaining: number;
}

export class SlidingWindowRateLimiter {
  private readonly buckets = new Map<string, number[]>();
  private readonly maxRequests: number;
  private readonly windowMs: number;
  private readonly nowFn: () => number;

  constructor(
    maxRequests = SERVER_GEMINI_CONFIG.userParseLimitPerMinute,
    windowMs = SERVER_GEMINI_CONFIG.userRateWindowMs,
    nowFn = () => Date.now()
  ) {
    this.maxRequests = maxRequests;
    this.windowMs = windowMs;
    this.nowFn = nowFn;
  }

  consume(userKey: string): RateLimitCheckResult {
    const now = this.nowFn();
    const cutoff = now - this.windowMs;
    const prev = (this.buckets.get(userKey) ?? []).filter((ts) => ts > cutoff);

    if (prev.length >= this.maxRequests) {
      const oldest = prev[0];
      const retryAfterSeconds = Math.max(1, Math.ceil((oldest + this.windowMs - now) / 1000));
      this.buckets.set(userKey, prev);
      return { allowed: false, retryAfterSeconds, remaining: 0 };
    }

    prev.push(now);
    this.buckets.set(userKey, prev);
    return {
      allowed: true,
      retryAfterSeconds: 0,
      remaining: Math.max(0, this.maxRequests - prev.length),
    };
  }
}

export class DailyCapTracker {
  private dayKey = '';
  private count = 0;
  private readonly maxDailyCalls: number;
  private readonly nowFn: () => number;

  constructor(
    maxDailyCalls = SERVER_GEMINI_CONFIG.globalDailyAiCallCap,
    nowFn = () => Date.now()
  ) {
    this.maxDailyCalls = maxDailyCalls;
    this.nowFn = nowFn;
    this.dayKey = this.currentDayKey();
  }

  private currentDayKey(): string {
    return new Date(this.nowFn()).toISOString().slice(0, 10);
  }

  private syncDay(): void {
    const key = this.currentDayKey();
    if (key !== this.dayKey) {
      this.dayKey = key;
      this.count = 0;
    }
  }

  getRemainingCalls(): number {
    this.syncDay();
    return Math.max(0, this.maxDailyCalls - this.count);
  }

  getUsedCalls(): number {
    this.syncDay();
    return this.count;
  }

  tryConsume(): { allowed: boolean; retryAfterSeconds: number; used: number; cap: number } {
    this.syncDay();
    if (this.count >= this.maxDailyCalls) {
      const now = new Date(this.nowFn());
      const nextMidnightUtc = Date.UTC(
        now.getUTCFullYear(),
        now.getUTCMonth(),
        now.getUTCDate() + 1,
        0,
        0,
        0
      );
      const retryAfterSeconds = Math.max(1, Math.ceil((nextMidnightUtc - now.getTime()) / 1000));
      return {
        allowed: false,
        retryAfterSeconds,
        used: this.count,
        cap: this.maxDailyCalls,
      };
    }
    this.count += 1;
    return {
      allowed: true,
      retryAfterSeconds: 0,
      used: this.count,
      cap: this.maxDailyCalls,
    };
  }
}

export interface ModelAttemptDetail {
  model: string;
  attempt: number;
  ok: boolean;
  errorCode: string | null;
  httpStatus: number | null;
  ms: number;
}

export class GeminiFailoverExhaustedError extends Error {
  errorCode: string;
  httpStatus: number;
  retryAfterSeconds: number | null;
  usedModel: string;
  fallbackUsed: boolean;
  modelsTried: string[];
  attemptDetails: ModelAttemptDetail[];

  constructor(params: {
    errorCode: string;
    message: string;
    httpStatus: number;
    retryAfterSeconds: number | null;
    usedModel: string;
    fallbackUsed: boolean;
    modelsTried: string[];
    attemptDetails?: ModelAttemptDetail[];
  }) {
    super(params.message);
    this.name = 'GeminiFailoverExhaustedError';
    this.errorCode = params.errorCode;
    this.httpStatus = params.httpStatus;
    this.retryAfterSeconds = params.retryAfterSeconds;
    this.usedModel = params.usedModel;
    this.fallbackUsed = params.fallbackUsed;
    this.modelsTried = params.modelsTried;
    this.attemptDetails = params.attemptDetails ?? [];
  }
}

export class ModelCooldownTracker {
  private readonly cooldowns = new Map<
    string,
    { blockedUntilMs: number; errorCode: string; retryAfterSeconds: number; message: string }
  >();
  private readonly nowFn: () => number;

  constructor(nowFn = () => Date.now()) {
    this.nowFn = nowFn;
  }

  private static makeKey(modelId: string, apiKeyFingerprint = 'default'): string {
    return `${apiKeyFingerprint}:${modelId}`;
  }

  getActiveCooldown(
    modelId: string,
    apiKeyFingerprint = 'default'
  ): {
    remainingSeconds: number;
    errorCode: string;
    message: string;
  } | null {
    const key = ModelCooldownTracker.makeKey(modelId, apiKeyFingerprint);
    const entry = this.cooldowns.get(key);
    if (!entry) return null;
    const now = this.nowFn();
    if (now >= entry.blockedUntilMs) {
      this.cooldowns.delete(key);
      return null;
    }
    return {
      remainingSeconds: Math.max(1, Math.ceil((entry.blockedUntilMs - now) / 1000)),
      errorCode: entry.errorCode,
      message: entry.message,
    };
  }

  markCooldown(params: {
    modelId: string;
    apiKeyFingerprint?: string;
    cooldownSeconds: number;
    errorCode: string;
    message: string;
  }): void {
    const key = ModelCooldownTracker.makeKey(
      params.modelId,
      params.apiKeyFingerprint ?? 'default'
    );
    const boundedSec = Math.max(5, Math.min(3600, Math.ceil(params.cooldownSeconds)));
    this.cooldowns.set(key, {
      blockedUntilMs: this.nowFn() + boundedSec * 1000,
      errorCode: params.errorCode,
      retryAfterSeconds: Math.ceil(params.cooldownSeconds),
      message: params.message,
    });
  }

  clearModel(modelId: string, apiKeyFingerprint = 'default'): void {
    this.cooldowns.delete(ModelCooldownTracker.makeKey(modelId, apiKeyFingerprint));
  }
}

export async function withTimeout<T>(
  promiseOrFactory: Promise<T> | ((signal: AbortSignal) => Promise<T>),
  ms: number,
  label = 'Gemini request'
): Promise<T> {
  const controller = new AbortController();
  let timer: NodeJS.Timeout | undefined;
  try {
    const promise =
      typeof promiseOrFactory === 'function'
        ? promiseOrFactory(controller.signal)
        : promiseOrFactory;

    return await Promise.race([
      promise,
      new Promise<never>((_resolve, reject) => {
        timer = setTimeout(() => {
          const timeoutErr = new Error(
            `GEMINI_TIMEOUT: ${label} timed out after ${Math.round(ms / 1000)}s.`
          );
          controller.abort(timeoutErr);
          reject(timeoutErr);
        }, ms);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export function computeJitteredBackoffMs(baseMs: number, randomFn = Math.random): number {
  // +/- 20% jitter around the base delay (~0.8s, then ~2s)
  const factor = 0.8 + randomFn() * 0.4;
  return Math.max(100, Math.round(baseMs * factor));
}

export interface FailoverExecutionOptions {
  timeoutMs: number;
  overallTimeoutMs?: number;
  models?: readonly GeminiModelConfig[];
  retry503BaseMs?: readonly number[];
  maxInline429DelayWaitMs?: number;
  cooldownTracker?: ModelCooldownTracker;
  apiKeyFingerprint?: string;
  bypassCooldown?: boolean;
  sleepFn?: (ms: number) => Promise<void>;
  randomFn?: () => number;
  onUpstreamAttempt?: () => { allowed: boolean; retryAfterSeconds: number };
  logger?: Pick<Console, 'warn' | 'error'>;
}

export interface FailoverResult<T> {
  result: T;
  usedModel: string;
  fallbackUsed: boolean;
  modelsTried: string[];
  attemptDetails: ModelAttemptDetail[];
}

export async function executeWithModelFailover<T>(
  fn: (modelCfg: GeminiModelConfig, signal: AbortSignal) => Promise<T>,
  options: FailoverExecutionOptions
): Promise<FailoverResult<T>> {
  const models = options.models ?? GEMINI_MODEL_CHAIN;
  const retry503BaseMs = options.retry503BaseMs ?? SERVER_GEMINI_CONFIG.serviceUnavailableRetryBaseMs;
  const maxInline429WaitMs =
    options.maxInline429DelayWaitMs ?? SERVER_GEMINI_CONFIG.maxInline429DelayWaitMs;
  const overallBudgetMs =
    options.overallTimeoutMs ?? Math.max(options.timeoutMs * 2 + 4000, options.timeoutMs);
  const startedAllAt = Date.now();
  const sleep = options.sleepFn ?? ((ms: number) => new Promise((r) => setTimeout(r, ms)));
  const randomFn = options.randomFn ?? Math.random;
  const log = options.logger ?? console;
  const keyFp = options.apiKeyFingerprint ?? 'default';

  const modelsTried: string[] = [];
  const attemptDetails: ModelAttemptDetail[] = [];
  let lastErr: unknown;
  let lastModelId = models[0]?.id ?? 'unknown';

  for (let modelIdx = 0; modelIdx < models.length; modelIdx++) {
    const modelCfg = models[modelIdx];
    const remainingBudgetMs = overallBudgetMs - (Date.now() - startedAllAt);
    if (modelIdx > 0 && remainingBudgetMs < 1500) {
      log.warn(
        `[Gemini] Overall timeout budget exhausted (${overallBudgetMs}ms); stopping failover before "${modelCfg.id}".`
      );
      break;
    }

    if (options.cooldownTracker && !options.bypassCooldown) {
      const activeCooldown = options.cooldownTracker.getActiveCooldown(modelCfg.id, keyFp);
      if (activeCooldown) {
        modelsTried.push(modelCfg.id);
        lastModelId = modelCfg.id;
        lastErr = new Error(
          JSON.stringify({
            error: {
              code: 429,
              message: activeCooldown.message,
              status: 'RESOURCE_EXHAUSTED',
              details: [{ retryDelay: `${activeCooldown.remainingSeconds}s` }],
            },
          })
        );
        attemptDetails.push({
          model: modelCfg.id,
          attempt: 0,
          ok: false,
          errorCode: activeCooldown.errorCode,
          httpStatus: 429,
          ms: 0,
        });
        log.warn(
          `[Gemini] Skipping "${modelCfg.id}" (${activeCooldown.errorCode} cooldown, ${activeCooldown.remainingSeconds}s remaining).`
        );
        continue;
      }
    }

    modelsTried.push(modelCfg.id);
    lastModelId = modelCfg.id;

    let attempt = 0;
    while (true) {
      const budgetLeftMs = overallBudgetMs - (Date.now() - startedAllAt);
      if (attempt > 0 && budgetLeftMs < 1500) {
        break;
      }
      const effectiveTimeoutMs = Math.max(1000, Math.min(options.timeoutMs, budgetLeftMs));

      if (options.onUpstreamAttempt) {
        const capCheck = options.onUpstreamAttempt();
        if (!capCheck.allowed) {
          throw new GeminiFailoverExhaustedError({
            errorCode: 'DAILY_CAP_REACHED',
            message: 'AI limit reached, using free mode.',
            httpStatus: 429,
            retryAfterSeconds: capCheck.retryAfterSeconds,
            usedModel: modelCfg.id,
            fallbackUsed: modelIdx > 0,
            modelsTried,
            attemptDetails,
          });
        }
      }

      const attemptStartedAt = Date.now();
      try {
        const result = await withTimeout(
          (signal) => fn(modelCfg, signal),
          effectiveTimeoutMs,
          modelCfg.id
        );
        options.cooldownTracker?.clearModel(modelCfg.id, keyFp);
        attemptDetails.push({
          model: modelCfg.id,
          attempt: attempt + 1,
          ok: true,
          errorCode: null,
          httpStatus: 200,
          ms: Date.now() - attemptStartedAt,
        });
        return {
          result,
          usedModel: modelCfg.id,
          fallbackUsed: modelIdx > 0,
          modelsTried,
          attemptDetails,
        };
      } catch (err) {
        lastErr = err;
        const classified = classifyGeminiError(err);
        attemptDetails.push({
          model: modelCfg.id,
          attempt: attempt + 1,
          ok: false,
          errorCode: classified.code,
          httpStatus: classified.httpStatus,
          ms: Date.now() - attemptStartedAt,
        });

        // Only retry/failover on 429, 503, or TIMEOUT
        const is429 = classified.httpStatus === 429;
        const is503 = classified.httpStatus === 503;
        const isTimeout = classified.code === 'TIMEOUT';

        if (!is429 && !is503 && !isTimeout) {
          log.error(
            `[Gemini] Model "${modelCfg.id}" (attempt ${attempt + 1}) failed with ${classified.code}:`,
            err
          );
          throw new GeminiFailoverExhaustedError({
            errorCode: classified.code,
            message: classified.message,
            httpStatus: classified.httpStatus,
            retryAfterSeconds: classified.retryAfterSeconds,
            usedModel: modelCfg.id,
            fallbackUsed: modelIdx > 0,
            modelsTried,
            attemptDetails,
          });
        }

        // Transient or quota issues are handled via failover/free fallback -> log as warning, not unhandled error
        log.warn(
          `[Gemini] Model "${modelCfg.id}" (attempt ${attempt + 1}) returned ${classified.code} (${classified.httpStatus}): ${classified.message}`
        );

        // Cache long-lived 429 quota cooldowns so subsequent calls avoid hammering exhausted Free Tier quota
        if (
          is429 &&
          options.cooldownTracker &&
          classified.retryAfterSeconds &&
          classified.retryAfterSeconds >= 60
        ) {
          options.cooldownTracker.markCooldown({
            modelId: modelCfg.id,
            apiKeyFingerprint: keyFp,
            cooldownSeconds: classified.retryAfterSeconds,
            errorCode: classified.code,
            message: classified.message,
          });
        }

        // On 503: retry the same model up to retry503BaseMs.length times with backoff + jitter
        if (is503 && attempt < retry503BaseMs.length) {
          const waitMs = computeJitteredBackoffMs(retry503BaseMs[attempt], randomFn);
          const remainingAfter = overallBudgetMs - (Date.now() - startedAllAt);
          if (remainingAfter - waitMs < 2000) {
            break;
          }
          log.warn(
            `[Gemini] 503 on "${modelCfg.id}", retrying same model in ${waitMs}ms (retry ${attempt + 1}/${retry503BaseMs.length}).`
          );
          await sleep(waitMs);
          attempt += 1;
          continue;
        }

        // On 429: do NOT retry the same model; respect short retryDelay before moving to next model
        if (is429) {
          const hasNextModel = modelIdx + 1 < models.length;
          if (hasNextModel && classified.retryAfterSeconds && classified.retryAfterSeconds > 0) {
            const delayMs = Math.min(classified.retryAfterSeconds * 1000, maxInline429WaitMs);
            const remainingAfter = overallBudgetMs - (Date.now() - startedAllAt);
            if (delayMs > 0 && remainingAfter - delayMs >= 2000) {
              log.warn(
                `[Gemini] 429 on "${modelCfg.id}" (retryDelay=${classified.retryAfterSeconds}s). Waiting ${delayMs}ms before trying next model.`
              );
              await sleep(delayMs);
            }
          }
          break;
        }

        // On TIMEOUT or exhausted 503 retries: move to next model
        break;
      }
    }
  }

  const finalClassified = classifyGeminiError(lastErr);
  const hadTransientFlashFailure = attemptDetails.some(
    (d) => d.errorCode === 'SERVICE_UNAVAILABLE' || d.errorCode === 'TIMEOUT'
  );
  const isFreeTierZeroQuota =
    finalClassified.code === 'QUOTA_EXCEEDED' &&
    /limit:\s*0\b/i.test(finalClassified.message) &&
    /free tier/i.test(finalClassified.message);

  if (hadTransientFlashFailure && isFreeTierZeroQuota) {
    throw new GeminiFailoverExhaustedError({
      errorCode: 'SERVICE_UNAVAILABLE',
      message:
        'Flash models are temporarily busy (503) and the Pro fallback requires a billing-enabled API key. Please tap Retry in a few seconds, or use Manual Entry.',
      httpStatus: 503,
      retryAfterSeconds: 5,
      usedModel: lastModelId,
      fallbackUsed: modelsTried.length > 1,
      modelsTried,
      attemptDetails,
    });
  }

  throw new GeminiFailoverExhaustedError({
    errorCode: finalClassified.code,
    message: finalClassified.message,
    httpStatus: finalClassified.httpStatus,
    retryAfterSeconds: finalClassified.retryAfterSeconds,
    usedModel: lastModelId,
    fallbackUsed: modelsTried.length > 1,
    modelsTried,
    attemptDetails,
  });
}
