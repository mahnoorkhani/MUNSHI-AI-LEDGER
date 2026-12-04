import { ThinkingLevel } from '@google/genai';

export interface GeminiModelConfig {
  id: string;
  label: string;
  tier: 'flash-primary' | 'flash-fallback' | 'pro-fallback';
  thinkingLevel: ThinkingLevel;
  temperature?: number;
}

/**
 * Ordered Gemini model fallback chain (free-tier compatible models).
 * 1. Primary: fastest Flash-class model with audio + JSON schema support
 * 2. Fallback: Gemini 4 Flash-class model
 */
export const GEMINI_MODEL_CHAIN: readonly GeminiModelConfig[] = [
  {
    id: 'gemini-3.1-flash-lite',
    label: 'Flash Lite (Primary)',
    tier: 'flash-primary',
    thinkingLevel: ThinkingLevel.MINIMAL,
    temperature: 0.1,
  },
  {
    id: 'gemini-4-hydrogen',
    label: 'Gemini 4 Flash (Fallback)',
    tier: 'flash-fallback',
    thinkingLevel: ThinkingLevel.LOW,
  },
] as const;

export const SERVER_GEMINI_CONFIG = {
  audioTimeoutMs: 35_000,
  textTimeoutMs: 12_000,
  diagnosticsTimeoutMs: 8_000,
  overallAudioTimeoutMs: 45_000,
  overallTextTimeoutMs: 25_000,
  overallDiagnosticsTimeoutMs: 16_000,
  extractionMaxOutputTokens: 400,
  summaryMaxOutputTokens: 400,
  reminderMaxOutputTokens: 400,
  // 503 retry schedule: up to 2 retries on the same model (~0.8s then ~2s with jitter)
  serviceUnavailableRetryBaseMs: [800, 2000] as readonly number[],
  // Cap in-request wait for 429 retryDelay so HTTP requests remain responsive while honoring short delays
  maxInline429DelayWaitMs: 3_000,
  // Caching & deduplication
  textCacheTtlMs: 10 * 60 * 1000,
  // Per-user rate limit & global daily cost-safety cap
  userParseLimitPerMinute: 30,
  userRateWindowMs: 60 * 1000,
  globalDailyAiCallCap: Math.max(1, Number(process.env.GEMINI_DAILY_CAP || 150)),
} as const;
