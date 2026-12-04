import 'dotenv/config';
import crypto from 'crypto';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';
import { findUnprovidedNumbers } from './src/lib/ledger';
import { classifyGeminiError } from './src/lib/geminiErrors';
import {
  GEMINI_MODEL_CHAIN,
  SERVER_GEMINI_CONFIG,
  type GeminiModelConfig,
} from './server/geminiConfig';
import {
  DailyCapTracker,
  GeminiFailoverExhaustedError,
  InFlightDeduplicator,
  ModelCooldownTracker,
  SlidingWindowRateLimiter,
  TtlCache,
  executeWithModelFailover,
  withTimeout,
} from './server/resilience';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const MAX_VOICE_BYTES = 15 * 1024 * 1024;
const ALLOWED_AUDIO_MIME_REGEX = /^audio\/(webm|mp4)(?:\s*;.*)?$/i;

function getApiKeyFingerprint(): string {
  const apiKey = process.env.GEMINI_API_KEY || '';
  if (!apiKey) return 'none';
  return crypto.createHash('sha256').update(apiKey).digest('hex').slice(0, 12);
}

function isHandledTransientErrorCode(code: string): boolean {
  return (
    code === 'QUOTA_EXCEEDED' ||
    code === 'RATE_LIMITED' ||
    code === 'SERVICE_UNAVAILABLE' ||
    code === 'TIMEOUT' ||
    code === 'DAILY_CAP_REACHED' ||
    code === 'USER_RATE_LIMITED'
  );
}

function logRouteFailure(route: string, err: unknown): void {
  const code =
    err instanceof GeminiFailoverExhaustedError
      ? err.errorCode
      : classifyGeminiError(err).code;
  const msg = err instanceof Error ? err.message : String(err);
  if (isHandledTransientErrorCode(code)) {
    console.warn(`${route} handled ${code}: ${msg}`);
  } else {
    console.error(`${route} full error:`, err);
  }
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function getUserKey(req: express.Request): string {
  const fromBody =
    req.body && typeof req.body === 'object' && typeof req.body.userId === 'string'
      ? req.body.userId.trim()
      : '';
  const fromHeader =
    typeof req.headers['x-user-id'] === 'string' ? req.headers['x-user-id'].trim() : '';
  return fromBody || fromHeader || req.ip || 'anonymous';
}

function buildApiErrorPayload(params: {
  errorCode: string;
  message: string;
  retryAfterSeconds?: number | null;
  usedModel?: string | null;
  fallbackUsed?: boolean;
  dailyCallsUsed?: number;
  dailyCallsCap?: number;
}) {
  return {
    error_code: params.errorCode,
    message: params.message,
    retry_after_seconds: params.retryAfterSeconds ?? null,
    used_model: params.usedModel ?? null,
    fallback_used: Boolean(params.fallbackUsed),
    ...(typeof params.dailyCallsUsed === 'number'
      ? { daily_calls_used: params.dailyCallsUsed }
      : {}),
    ...(typeof params.dailyCallsCap === 'number'
      ? { daily_calls_cap: params.dailyCallsCap }
      : {}),
  };
}

function sendJsonErrorFromCaught(
  res: express.Response,
  err: unknown,
  dailyCapTracker?: DailyCapTracker
): void {
  const usageFields = dailyCapTracker
    ? {
        dailyCallsUsed: dailyCapTracker.getUsedCalls(),
        dailyCallsCap: SERVER_GEMINI_CONFIG.globalDailyAiCallCap,
      }
    : {};

  if (err instanceof GeminiFailoverExhaustedError) {
    res.status(err.httpStatus).json(
      buildApiErrorPayload({
        errorCode: err.errorCode,
        message: err.message,
        retryAfterSeconds: err.retryAfterSeconds,
        usedModel: err.usedModel,
        fallbackUsed: err.fallbackUsed,
        ...usageFields,
      })
    );
    return;
  }

  const classified = classifyGeminiError(err);
  res.status(classified.httpStatus).json(
    buildApiErrorPayload({
      errorCode: classified.code,
      message: classified.message,
      retryAfterSeconds: classified.retryAfterSeconds,
      usedModel: null,
      fallbackUsed: false,
      ...usageFields,
    })
  );
}

function buildModelGenConfig(
  modelCfg: GeminiModelConfig,
  base: Record<string, unknown>,
  signal?: AbortSignal
): Record<string, unknown> {
  return {
    ...base,
    thinkingConfig: { thinkingLevel: modelCfg.thinkingLevel },
    ...(typeof modelCfg.temperature === 'number' ? { temperature: modelCfg.temperature } : {}),
    ...(signal ? { abortSignal: signal } : {}),
  };
}

async function startServer() {
  const app = express();
  app.use('/api/parse-entry', express.json({ limit: '15mb' }));
  app.use(express.json({ limit: '15mb' }));

  const textParseCache = new TtlCache<Record<string, unknown>>(SERVER_GEMINI_CONFIG.textCacheTtlMs);
  const reminderCache = new TtlCache<Record<string, unknown>>(SERVER_GEMINI_CONFIG.textCacheTtlMs);
  const summaryCache = new TtlCache<Record<string, unknown>>(SERVER_GEMINI_CONFIG.textCacheTtlMs);
  const inFlightDedup = new InFlightDeduplicator();
  const userParseLimiter = new SlidingWindowRateLimiter(
    SERVER_GEMINI_CONFIG.userParseLimitPerMinute,
    SERVER_GEMINI_CONFIG.userRateWindowMs
  );
  const dailyCapTracker = new DailyCapTracker(SERVER_GEMINI_CONFIG.globalDailyAiCallCap);
  const cooldownTracker = new ModelCooldownTracker();

  app.get('/api/health', (_req, res) => {
    try {
      const keyFp = getApiKeyFingerprint();
      const allModelsInCooldown = GEMINI_MODEL_CHAIN.every(
        (m) => cooldownTracker.getActiveCooldown(m.id, keyFp) !== null
      );
      res.json({
        ok: true,
        daily_calls_used: dailyCapTracker.getUsedCalls(),
        daily_calls_cap: SERVER_GEMINI_CONFIG.globalDailyAiCallCap,
        upstream_quota_exhausted: allModelsInCooldown,
      });
    } catch (err) {
      logRouteFailure('/api/health', err);
      sendJsonErrorFromCaught(res, err);
    }
  });

  // Diagnostics endpoint: minimal 1-shot-per-model check returning ok, ms, model, models_tried, error_code, message
  app.post('/api/test-gemini', async (_req, res) => {
    const startedAt = Date.now();
    try {
      const ai = getGeminiClient();
      const outcome = await executeWithModelFailover(
        (modelCfg, signal) =>
          ai.models.generateContent({
            model: modelCfg.id,
            contents: 'Reply with OK',
            config: buildModelGenConfig(
              modelCfg,
              {
                maxOutputTokens: 32,
              },
              signal
            ),
          }),
        {
          timeoutMs: SERVER_GEMINI_CONFIG.diagnosticsTimeoutMs,
          overallTimeoutMs: SERVER_GEMINI_CONFIG.overallDiagnosticsTimeoutMs,
          retry503BaseMs: [],
          cooldownTracker,
          apiKeyFingerprint: getApiKeyFingerprint(),
          bypassCooldown: true,
          onUpstreamAttempt: () => dailyCapTracker.tryConsume(),
        }
      );

      const reply = (outcome.result.text ?? '').trim();
      res.json({
        ok: true,
        ms: Date.now() - startedAt,
        model: outcome.usedModel,
        models_tried: outcome.modelsTried,
        attempt_details: outcome.attemptDetails,
        fallback_used: outcome.fallbackUsed,
        reply: reply || 'OK',
        error_code: null,
        message: 'Gemini responded normally.',
        retry_after_seconds: null,
        daily_calls_used: dailyCapTracker.getUsedCalls(),
        daily_calls_cap: SERVER_GEMINI_CONFIG.globalDailyAiCallCap,
      });
    } catch (err) {
      logRouteFailure('/api/test-gemini', err);
      if (err instanceof GeminiFailoverExhaustedError) {
        res.json({
          ok: false,
          ms: Date.now() - startedAt,
          model: err.usedModel,
          models_tried: err.modelsTried,
          attempt_details: err.attemptDetails,
          fallback_used: err.fallbackUsed,
          error_code: err.errorCode,
          message: err.message,
          retry_after_seconds: err.retryAfterSeconds,
          daily_calls_used: dailyCapTracker.getUsedCalls(),
          daily_calls_cap: SERVER_GEMINI_CONFIG.globalDailyAiCallCap,
        });
        return;
      }
      const classified = classifyGeminiError(err);
      res.json({
        ok: false,
        ms: Date.now() - startedAt,
        model: GEMINI_MODEL_CHAIN[0].id,
        models_tried: [GEMINI_MODEL_CHAIN[0].id],
        attempt_details: [],
        fallback_used: false,
        error_code: classified.code,
        message: classified.message,
        retry_after_seconds: classified.retryAfterSeconds,
        daily_calls_used: dailyCapTracker.getUsedCalls(),
        daily_calls_cap: SERVER_GEMINI_CONFIG.globalDailyAiCallCap,
      });
    }
  });

  // Single-call text-only AI assist for low-confidence local parses (no retries, no failover)
  app.post('/api/improve-entry', async (req, res) => {
    try {
      const { transcript, customerNames, language } = req.body ?? {};
      const cleanTranscript = typeof transcript === 'string' ? transcript.trim() : '';
      if (!cleanTranscript) {
        res.status(400).json(
          buildApiErrorPayload({
            errorCode: 'INVALID_INPUT',
            message: 'Transcript text is required.',
            dailyCallsUsed: dailyCapTracker.getUsedCalls(),
            dailyCallsCap: SERVER_GEMINI_CONFIG.globalDailyAiCallCap,
          })
        );
        return;
      }
      if (cleanTranscript.length > 800) {
        res.status(400).json(
          buildApiErrorPayload({
            errorCode: 'TEXT_TOO_LONG',
            message: 'Transcript is too long (max 800 characters).',
            dailyCallsUsed: dailyCapTracker.getUsedCalls(),
            dailyCallsCap: SERVER_GEMINI_CONFIG.globalDailyAiCallCap,
          })
        );
        return;
      }

      const safeKnownNames = Array.isArray(customerNames)
        ? customerNames
            .filter((n): n is string => typeof n === 'string' && n.trim().length > 0)
            .slice(0, 60)
        : [];
      const userKey = getUserKey(req);
      const safeLang = language === 'ur' ? 'ur' : 'en';
      const cacheKey = JSON.stringify({
        mode: 'improve',
        text: cleanTranscript.toLowerCase(),
        lang: safeLang,
        names: safeKnownNames,
      });

      const cached = textParseCache.get(cacheKey);
      if (cached) {
        res.json({
          ...cached,
          cached: true,
          daily_calls_used: dailyCapTracker.getUsedCalls(),
          daily_calls_cap: SERVER_GEMINI_CONFIG.globalDailyAiCallCap,
        });
        return;
      }

      const dedupKey = `improve:${userKey}:${cacheKey}`;
      const { promise } = inFlightDedup.run(dedupKey, async () => {
        const rate = userParseLimiter.consume(userKey);
        if (!rate.allowed) {
          throw new GeminiFailoverExhaustedError({
            errorCode: 'USER_RATE_LIMITED',
            message: 'Too many requests (limit 30/min). Using local entry instead.',
            httpStatus: 429,
            retryAfterSeconds: rate.retryAfterSeconds,
            usedModel: GEMINI_MODEL_CHAIN[0].id,
            fallbackUsed: false,
            modelsTried: [],
          });
        }

        const modelCfg = GEMINI_MODEL_CHAIN[0];
        const keyFp = getApiKeyFingerprint();
        const activeCooldown = cooldownTracker.getActiveCooldown(modelCfg.id, keyFp);
        if (activeCooldown) {
          throw new GeminiFailoverExhaustedError({
            errorCode: activeCooldown.errorCode,
            message: activeCooldown.message,
            httpStatus: 429,
            retryAfterSeconds: activeCooldown.remainingSeconds,
            usedModel: modelCfg.id,
            fallbackUsed: false,
            modelsTried: [modelCfg.id],
          });
        }

        const capCheck = dailyCapTracker.tryConsume();
        if (!capCheck.allowed) {
          throw new GeminiFailoverExhaustedError({
            errorCode: 'DAILY_CAP_REACHED',
            message: 'AI limit reached, using free mode.',
            httpStatus: 429,
            retryAfterSeconds: capCheck.retryAfterSeconds,
            usedModel: modelCfg.id,
            fallbackUsed: false,
            modelsTried: [],
          });
        }

        const ai = getGeminiClient();

        const systemInstruction = [
          'You are Munshi, a precise bookkeeping parser for Pakistani kiryana and small retail shopkeepers.',
          'Extract strict JSON fields from this short Roman Urdu, Urdu script, or English shop entry:',
          '- intent: "credit" if customer took goods on udhaar/credit; "payment" if customer paid cash/wapsi; "unknown" if unclear.',
          '- customer_name: customer or shop name (empty string if none).',
          '- amount_pkr: positive PKR integer (convert Urdu words like dedh hazar=1500, dhai sau=250, paune do sau=175). 0 if unclear.',
          '- items: concise comma-separated items or reason.',
          '- confidence: 0 to 1.',
          '- transcript: original transcript verbatim.',
          safeKnownNames.length > 0 ? `Known customers: ${safeKnownNames.join(', ')}` : '',
        ]
          .filter(Boolean)
          .join('\n');

        let response;
        try {
          response = await withTimeout(
            (signal) =>
              ai.models.generateContent({
                model: modelCfg.id,
                contents: `Parse this shopkeeper ledger entry: "${cleanTranscript}"`,
                config: buildModelGenConfig(
                  modelCfg,
                  {
                    systemInstruction,
                    seed: 42,
                    maxOutputTokens: 300,
                    responseMimeType: 'application/json',
                    responseSchema: {
                      type: Type.OBJECT,
                      properties: {
                        intent: {
                          type: Type.STRING,
                          enum: ['credit', 'payment', 'unknown'],
                        },
                        customer_name: { type: Type.STRING },
                        amount_pkr: { type: Type.NUMBER },
                        items: { type: Type.STRING },
                        confidence: { type: Type.NUMBER },
                        transcript: { type: Type.STRING },
                      },
                      required: [
                        'intent',
                        'customer_name',
                        'amount_pkr',
                        'items',
                        'confidence',
                        'transcript',
                      ],
                    },
                  },
                  signal
                ),
              }),
            SERVER_GEMINI_CONFIG.textTimeoutMs,
            modelCfg.id
          );
          cooldownTracker.clearModel(modelCfg.id, keyFp);
        } catch (err) {
          const classified = classifyGeminiError(err);
          if (
            classified.httpStatus === 429 &&
            classified.retryAfterSeconds &&
            classified.retryAfterSeconds >= 60
          ) {
            cooldownTracker.markCooldown({
              modelId: modelCfg.id,
              apiKeyFingerprint: keyFp,
              cooldownSeconds: classified.retryAfterSeconds,
              errorCode: classified.code,
              message: classified.message,
            });
          }
          logRouteFailure('/api/improve-entry (single-call)', err);
          throw new GeminiFailoverExhaustedError({
            errorCode: classified.code,
            message: classified.message,
            httpStatus: classified.httpStatus,
            retryAfterSeconds: classified.retryAfterSeconds,
            usedModel: modelCfg.id,
            fallbackUsed: false,
            modelsTried: [modelCfg.id],
          });
        }

        const raw = (response.text ?? '').trim();
        if (!raw) {
          throw new GeminiFailoverExhaustedError({
            errorCode: 'EMPTY_RESPONSE',
            message: 'Model returned an empty response.',
            httpStatus: 502,
            retryAfterSeconds: null,
            usedModel: modelCfg.id,
            fallbackUsed: false,
            modelsTried: [modelCfg.id],
          });
        }

        const parsed = JSON.parse(raw);
        const payload = {
          intent:
            parsed.intent === 'credit' || parsed.intent === 'payment'
              ? parsed.intent
              : 'unknown',
          customer_name: typeof parsed.customer_name === 'string' ? parsed.customer_name.trim() : '',
          amount_pkr: Number.isFinite(Number(parsed.amount_pkr)) ? Number(parsed.amount_pkr) : 0,
          items: typeof parsed.items === 'string' ? parsed.items.trim() : '',
          confidence: Math.max(0, Math.min(1, Number(parsed.confidence ?? 0))),
          transcript:
            typeof parsed.transcript === 'string' && parsed.transcript.trim()
              ? parsed.transcript.trim()
              : cleanTranscript,
          source: 'text',
          used_model: modelCfg.id,
          fallback_used: false,
          cached: false,
        };

        textParseCache.set(cacheKey, payload);
        return payload;
      });

      const result = await promise;
      res.json({
        ...result,
        daily_calls_used: dailyCapTracker.getUsedCalls(),
        daily_calls_cap: SERVER_GEMINI_CONFIG.globalDailyAiCallCap,
      });
    } catch (err) {
      logRouteFailure('/api/improve-entry', err);
      sendJsonErrorFromCaught(res, err, dailyCapTracker);
    }
  });

  // 1. Parse voice note (base64 audio) or typed text into strict JSON
  app.post('/api/parse-entry', async (req, res) => {
    try {
      const { text, audioBase64, audioMimeType, customerNames, language } = req.body ?? {};
      const hasAudio = typeof audioBase64 === 'string' && audioBase64.length > 0;
      const hasText = typeof text === 'string' && text.trim().length > 0;

      if (!hasAudio && !hasText) {
        res.status(400).json(
          buildApiErrorPayload({
            errorCode: 'INVALID_INPUT',
            message: 'Provide either voice audio or typed text.',
          })
        );
        return;
      }

      if (hasText && text.length > 800) {
        res.status(400).json(
          buildApiErrorPayload({
            errorCode: 'TEXT_TOO_LONG',
            message: 'Text input is too long (max 800 characters).',
          })
        );
        return;
      }

      if (hasAudio && Buffer.byteLength(audioBase64, 'utf8') > MAX_VOICE_BYTES) {
        res.status(413).json(
          buildApiErrorPayload({
            errorCode: 'PAYLOAD_TOO_LARGE',
            message: 'Audio recording is too large (max 15MB).',
          })
        );
        return;
      }

      let exactAudioMimeType = '';
      if (hasAudio) {
        exactAudioMimeType = typeof audioMimeType === 'string' ? audioMimeType.trim() : '';
        if (!ALLOWED_AUDIO_MIME_REGEX.test(exactAudioMimeType)) {
          res.status(400).json(
            buildApiErrorPayload({
              errorCode: 'UNSUPPORTED_AUDIO_MIME',
              message: `Unsupported audio MIME type "${exactAudioMimeType || 'missing'}". Accepted types: audio/webm, audio/mp4.`,
            })
          );
          return;
        }
      }

      const safeKnownNames = Array.isArray(customerNames)
        ? customerNames
            .filter((n): n is string => typeof n === 'string' && n.trim().length > 0)
            .slice(0, 60)
        : [];
      const userKey = getUserKey(req);
      const safeLang = language === 'ur' ? 'ur' : 'en';

      // Cache identical text inputs for 10 minutes
      const textCacheKey = !hasAudio
        ? JSON.stringify({
            text: text.trim().toLowerCase(),
            lang: safeLang,
            names: safeKnownNames,
          })
        : '';

      if (textCacheKey) {
        const cached = textParseCache.get(textCacheKey);
        if (cached) {
          res.json({
            ...cached,
            cached: true,
            daily_calls_used: dailyCapTracker.getUsedCalls(),
            daily_calls_cap: SERVER_GEMINI_CONFIG.globalDailyAiCallCap,
          });
          return;
        }
      }

      // Deduplicate identical in-flight requests from the same user
      const inputHash = hasAudio
        ? crypto.createHash('sha256').update(audioBase64).digest('hex')
        : textCacheKey;
      const dedupKey = `parse:${userKey}:${hasAudio ? 'audio' : 'text'}:${inputHash}`;

      const { promise } = inFlightDedup.run(dedupKey, async () => {
        // Rate limit only new non-cached, non-deduped AI parses
        const rate = userParseLimiter.consume(userKey);
        if (!rate.allowed) {
          throw new GeminiFailoverExhaustedError({
            errorCode: 'USER_RATE_LIMITED',
            message:
              'Too many AI parse requests (limit 30/min). Please wait briefly or use Manual Entry.',
            httpStatus: 429,
            retryAfterSeconds: rate.retryAfterSeconds,
            usedModel: GEMINI_MODEL_CHAIN[0].id,
            fallbackUsed: false,
            modelsTried: [],
          });
        }

        const ai = getGeminiClient();

        const systemInstruction = [
          'You are Munshi, an accurate bookkeeping parser for Pakistani kiryana and small retail shopkeepers.',
          'Input may be spoken or typed in Urdu, Roman Urdu, English, or code-switched mixed speech.',
          'In a single step, transcribe accurately (if audio) and extract strict JSON fields:',
          '- intent: "credit" if shopkeeper gave goods/udhaar/khata on credit ("udhaar", "likh lo", "khata mein daal do", "diya"); "payment" if customer paid money back ("wapsi", "wasooli", "jama", "diye", "paid", "cash mila"); "unknown" if unclear.',
          '- customer_name: the customer or shop name mentioned (preserve spelling or transliterate clearly to Roman script if spoken in Urdu, unless already in known names). Return empty string if none heard.',
          '- amount_pkr: positive number in Pakistani Rupees (convert words like "derh hazar" -> 1500, "paanch sau" -> 500, "dhai hazar" -> 2500). Return 0 if missing or unclear.',
          '- items: concise comma-separated items or reason (e.g. "Cheeni 5kg, Patti" or "Cash wapsi").',
          '- confidence: number from 0 to 1 reflecting how clear and unambiguous the audio/text was. Use < 0.75 if noisy, mumbling, missing amount, missing customer, or ambiguous intent.',
          '- transcript: clean verbatim transcript of what was spoken or typed.',
          'Never invent amounts or customer names that were not stated.',
          safeKnownNames.length > 0
            ? `Known customer names in this shop (for spelling hint only): ${safeKnownNames.join(', ')}`
            : '',
          safeLang === 'ur'
            ? 'Shopkeeper UI is Urdu; keep items readable and transcript faithful.'
            : 'Keep Roman Urdu/English clean and concise.',
        ]
          .filter(Boolean)
          .join('\n');

        const parts: Array<
          { text: string } | { inlineData: { mimeType: string; data: string } }
        > = [];

        if (hasAudio) {
          parts.push({
            inlineData: {
              mimeType: exactAudioMimeType,
              data: audioBase64,
            },
          });
          parts.push({
            text: 'Listen to this Pakistani shopkeeper voice note and extract the ledger entry JSON.',
          });
        } else {
          parts.push({
            text: `Parse this shopkeeper ledger entry: "${text.trim()}"`,
          });
        }

        const timeoutMs = hasAudio
          ? SERVER_GEMINI_CONFIG.audioTimeoutMs
          : SERVER_GEMINI_CONFIG.textTimeoutMs;
        const overallTimeoutMs = hasAudio
          ? SERVER_GEMINI_CONFIG.overallAudioTimeoutMs
          : SERVER_GEMINI_CONFIG.overallTextTimeoutMs;

        const outcome = await executeWithModelFailover(
          (modelCfg, signal) =>
            ai.models.generateContent({
              model: modelCfg.id,
              contents: { parts },
              config: buildModelGenConfig(
                modelCfg,
                {
                  systemInstruction,
                  seed: 42,
                  maxOutputTokens: SERVER_GEMINI_CONFIG.extractionMaxOutputTokens,
                  responseMimeType: 'application/json',
                  responseSchema: {
                    type: Type.OBJECT,
                    properties: {
                      intent: {
                        type: Type.STRING,
                        enum: ['credit', 'payment', 'unknown'],
                      },
                      customer_name: { type: Type.STRING },
                      amount_pkr: { type: Type.NUMBER },
                      items: { type: Type.STRING },
                      confidence: { type: Type.NUMBER },
                      transcript: { type: Type.STRING },
                    },
                    required: [
                      'intent',
                      'customer_name',
                      'amount_pkr',
                      'items',
                      'confidence',
                      'transcript',
                    ],
                  },
                },
                signal
              ),
            }),
          {
            timeoutMs,
            overallTimeoutMs,
            cooldownTracker,
            apiKeyFingerprint: getApiKeyFingerprint(),
            onUpstreamAttempt: () => dailyCapTracker.tryConsume(),
          }
        );

        const raw = (outcome.result.text ?? '').trim();
        if (!raw) {
          throw new GeminiFailoverExhaustedError({
            errorCode: 'EMPTY_RESPONSE',
            message: 'Model returned an empty response.',
            httpStatus: 502,
            retryAfterSeconds: null,
            usedModel: outcome.usedModel,
            fallbackUsed: outcome.fallbackUsed,
            modelsTried: outcome.modelsTried,
          });
        }

        const parsed = JSON.parse(raw);
        const payload = {
          intent:
            parsed.intent === 'credit' || parsed.intent === 'payment'
              ? parsed.intent
              : 'unknown',
          customer_name: typeof parsed.customer_name === 'string' ? parsed.customer_name.trim() : '',
          amount_pkr: Number.isFinite(Number(parsed.amount_pkr)) ? Number(parsed.amount_pkr) : 0,
          items: typeof parsed.items === 'string' ? parsed.items.trim() : '',
          confidence: Math.max(0, Math.min(1, Number(parsed.confidence ?? 0))),
          transcript:
            typeof parsed.transcript === 'string' && parsed.transcript.trim()
              ? parsed.transcript.trim()
              : hasText
                ? text.trim()
                : '',
          used_model: outcome.usedModel,
          fallback_used: outcome.fallbackUsed,
          cached: false,
        };

        if (textCacheKey) {
          textParseCache.set(textCacheKey, payload);
        }

        return payload;
      });

      const result = await promise;
      res.json({
        ...result,
        daily_calls_used: dailyCapTracker.getUsedCalls(),
        daily_calls_cap: SERVER_GEMINI_CONFIG.globalDailyAiCallCap,
      });
    } catch (err) {
      logRouteFailure('/api/parse-entry', err);
      sendJsonErrorFromCaught(res, err, dailyCapTracker);
    }
  });

  // 2. Draft polite WhatsApp collection reminder template for an overdue customer
  app.post('/api/draft-reminder', async (req, res) => {
    try {
      const {
        customerName,
        urduName,
        daysOverdue,
        onTimePaymentsCount,
        language,
        tone,
        shopName,
        recentItems,
      } = req.body ?? {};

      if (typeof customerName !== 'string' || !customerName.trim()) {
        res.status(400).json(
          buildApiErrorPayload({
            errorCode: 'INVALID_INPUT',
            message: 'Customer name is required.',
          })
        );
        return;
      }

      const safeDaysOverdue = Math.max(1, Math.round(Number(daysOverdue || 7)));
      const safeOnTimeCount = Math.max(0, Math.round(Number(onTimePaymentsCount || 0)));
      const safeTone = tone === 'firm' ? 'firm' : 'gentle';
      const safeShop = String(shopName || 'our shop').slice(0, 80);
      const safeRecent = recentItems ? String(recentItems).slice(0, 180) : '';
      const safeLang = language === 'ur' ? 'ur' : language === 'roman_ur' ? 'roman_ur' : 'en';
      const userKey = getUserKey(req);

      const cacheKey = JSON.stringify({
        customerName: customerName.trim().toLowerCase(),
        urduName: String(urduName || '').trim(),
        safeDaysOverdue,
        safeOnTimeCount,
        safeLang,
        safeTone,
        safeShop,
        safeRecent,
      });

      const cached = reminderCache.get(cacheKey);
      if (cached) {
        res.json({
          ...cached,
          cached: true,
          daily_calls_used: dailyCapTracker.getUsedCalls(),
          daily_calls_cap: SERVER_GEMINI_CONFIG.globalDailyAiCallCap,
        });
        return;
      }

      const { promise } = inFlightDedup.run(`reminder:${userKey}:${cacheKey}`, async () => {
        const ai = getGeminiClient();

        const langLabel =
          safeLang === 'ur'
            ? 'Urdu script (Nastaliq-friendly polite Pakistani Urdu)'
            : safeLang === 'roman_ur'
              ? 'Roman Urdu (natural Pakistani WhatsApp style, e.g. Assalam o Alaikum...)'
              : 'English (warm, respectful Pakistani business English)';

        const toneLabel =
          safeTone === 'firm'
            ? 'firm, clear, and respectful (still completely polite with zero hostility)'
            : 'gentle, warm, neighborly, and courteous';

        const prompt = [
          `Draft a short, polite payment reminder (2 to 3 sentences) from shopkeeper "${safeShop}".`,
          `Customer: ${customerName.trim()}${urduName ? ` (${String(urduName).trim()})` : ''}`,
          `Days overdue: ${safeDaysOverdue} days`,
          `Number of past on-time payments by this customer: ${safeOnTimeCount}`,
          safeRecent ? `Recent items on khata: ${safeRecent}` : '',
          `Language: ${langLabel}`,
          `Tone: ${toneLabel}`,
          'STRICT RULES:',
          '- Begin with Assalam-o-Alaikum (or السلام علیکم in Urdu).',
          '- You MUST include the exact literal placeholder {amount} where the owed balance goes. NEVER invent, guess, or write any rupee amount or number yourself.',
          '- NO threats, NO intimidation, NO legal warnings, NO rude or shaming words.',
          safeOnTimeCount > 0
            ? `- Acknowledge politely that they have made ${safeOnTimeCount} on-time payment${safeOnTimeCount === 1 ? '' : 's'} in the past.`
            : '',
          '- Use the customer name directly (do not use [Name] or any placeholder other than {amount}).',
        ]
          .filter(Boolean)
          .join('\n');

        const outcome = await executeWithModelFailover(
          (modelCfg, signal) =>
            ai.models.generateContent({
              model: modelCfg.id,
              contents: prompt,
              config: buildModelGenConfig(
                modelCfg,
                {
                  seed: 42,
                  maxOutputTokens: SERVER_GEMINI_CONFIG.reminderMaxOutputTokens,
                  responseMimeType: 'application/json',
                  responseSchema: {
                    type: Type.OBJECT,
                    properties: {
                      template: { type: Type.STRING },
                    },
                    required: ['template'],
                  },
                },
                signal
              ),
            }),
          {
            timeoutMs: SERVER_GEMINI_CONFIG.textTimeoutMs,
            overallTimeoutMs: SERVER_GEMINI_CONFIG.overallTextTimeoutMs,
            cooldownTracker,
            apiKeyFingerprint: getApiKeyFingerprint(),
            onUpstreamAttempt: () => dailyCapTracker.tryConsume(),
          }
        );

        const parsed = JSON.parse((outcome.result.text ?? '{}').trim());
        if (!parsed.template || typeof parsed.template !== 'string') {
          throw new GeminiFailoverExhaustedError({
            errorCode: 'EMPTY_RESPONSE',
            message: 'Model did not return a reminder template.',
            httpStatus: 502,
            retryAfterSeconds: null,
            usedModel: outcome.usedModel,
            fallbackUsed: outcome.fallbackUsed,
            modelsTried: outcome.modelsTried,
          });
        }

        let template = parsed.template.trim();
        if (!/\{\s*amount\s*\}/i.test(template)) {
          template = `${template} ({amount})`;
        }

        const resultPayload = {
          template,
          used_model: outcome.usedModel,
          fallback_used: outcome.fallbackUsed,
          cached: false,
        };
        reminderCache.set(cacheKey, resultPayload);
        return resultPayload;
      });

      const result = await promise;
      res.json({
        ...result,
        daily_calls_used: dailyCapTracker.getUsedCalls(),
        daily_calls_cap: SERVER_GEMINI_CONFIG.globalDailyAiCallCap,
      });
    } catch (err) {
      logRouteFailure('/api/draft-reminder', err);
      sendJsonErrorFromCaught(res, err, dailyCapTracker);
    }
  });

  // 3. Generate a grounded 3-sentence AI summary for the Dashboard
  app.post('/api/dashboard-summary', async (req, res) => {
    try {
      const {
        totalOutstandingPkr,
        overdueCount,
        collectedThisWeekPkr,
        topDebtors,
        language,
      } = req.body ?? {};

      const safeTotal = Math.max(0, Math.round(Number(totalOutstandingPkr ?? 0)));
      const safeOverdue = Math.max(0, Math.round(Number(overdueCount ?? 0)));
      const safeCollectedWeek = Math.max(0, Math.round(Number(collectedThisWeekPkr ?? 0)));
      const safeLang = language === 'ur' ? 'ur' : 'en';

      const safeDebtors = Array.isArray(topDebtors)
        ? topDebtors.slice(0, 5).map((d: { name?: unknown; balancePkr?: unknown }) => ({
            name: String(d?.name ?? 'Customer').trim().slice(0, 100) || 'Customer',
            balancePkr: Math.max(0, Math.round(Number(d?.balancePkr ?? 0))),
          }))
        : [];

      const userKey = getUserKey(req);
      const cacheKey = JSON.stringify({
        safeTotal,
        safeOverdue,
        safeCollectedWeek,
        safeDebtors,
        safeLang,
      });

      const cached = summaryCache.get(cacheKey);
      if (cached) {
        res.json({
          ...cached,
          cached: true,
          daily_calls_used: dailyCapTracker.getUsedCalls(),
          daily_calls_cap: SERVER_GEMINI_CONFIG.globalDailyAiCallCap,
        });
        return;
      }

      const { promise } = inFlightDedup.run(`summary:${userKey}:${cacheKey}`, async () => {
        const allowedNumbers = Array.from(
          new Set<number>([
            safeTotal,
            safeOverdue,
            safeCollectedWeek,
            ...safeDebtors.map((d) => d.balancePkr),
          ])
        );

        const ai = getGeminiClient();

        const debtorsList =
          safeDebtors.length > 0
            ? safeDebtors
                .map((d) => `${d.name}: PKR ${d.balancePkr.toLocaleString('en-PK')}`)
                .join('; ')
            : 'None';

        const basePrompt = [
          'Write EXACTLY 3 concise sentences summarizing this Pakistani shopkeeper udhaar ledger.',
          'STRICT GROUNDING RULES:',
          '- Use ONLY the numbers explicitly listed in ALLOWED NUMBERS below. Do NOT emit any digit or number (ASCII 0-9 or Urdu ۰-۹) that is not in ALLOWED NUMBERS.',
          '- Do NOT calculate sums, differences, percentages, averages, or rankings with numbers.',
          '- Do NOT write "7 days", "top 5", "1st", "2nd", or any unprovided count — say "this week" and "top debtors" in words instead.',
          `Language: ${safeLang === 'ur' ? 'Natural Pakistani Urdu script' : 'Clear, concise English'}`,
          `Total Outstanding: PKR ${safeTotal.toLocaleString('en-PK')}`,
          `Overdue Count: ${safeOverdue}`,
          `Collected This Week: PKR ${safeCollectedWeek.toLocaleString('en-PK')}`,
          `Top Debtors: ${debtorsList}`,
          `ALLOWED NUMBERS (only these integers may appear anywhere in your response): ${allowedNumbers.join(', ')}`,
        ].join('\n');

        let usedModel: string = GEMINI_MODEL_CHAIN[0].id;
        let fallbackUsed = false;

        const requestSummary = async (promptText: string): Promise<string> => {
          const outcome = await executeWithModelFailover(
            (modelCfg, signal) =>
              ai.models.generateContent({
                model: modelCfg.id,
                contents: promptText,
                config: buildModelGenConfig(
                  modelCfg,
                  {
                    seed: 42,
                    maxOutputTokens: SERVER_GEMINI_CONFIG.summaryMaxOutputTokens,
                    responseMimeType: 'application/json',
                    responseSchema: {
                      type: Type.OBJECT,
                      properties: {
                        summary: { type: Type.STRING },
                      },
                      required: ['summary'],
                    },
                  },
                  signal
                ),
              }),
            {
              timeoutMs: SERVER_GEMINI_CONFIG.textTimeoutMs,
              overallTimeoutMs: SERVER_GEMINI_CONFIG.overallTextTimeoutMs,
              cooldownTracker,
              apiKeyFingerprint: getApiKeyFingerprint(),
              onUpstreamAttempt: () => dailyCapTracker.tryConsume(),
            }
          );
          usedModel = outcome.usedModel;
          fallbackUsed = fallbackUsed || outcome.fallbackUsed;

          const parsed = JSON.parse((outcome.result.text ?? '{}').trim());
          if (!parsed.summary || typeof parsed.summary !== 'string') {
            throw new GeminiFailoverExhaustedError({
              errorCode: 'EMPTY_RESPONSE',
              message: 'Model did not return a summary.',
              httpStatus: 502,
              retryAfterSeconds: null,
              usedModel: outcome.usedModel,
              fallbackUsed: outcome.fallbackUsed,
              modelsTried: outcome.modelsTried,
            });
          }
          return parsed.summary.trim();
        };

        let summary = await requestSummary(basePrompt);
        let unprovided = findUnprovidedNumbers(summary, allowedNumbers);

        if (unprovided.length > 0) {
          const retryPrompt = `${basePrompt}\n\nYour previous draft contained unprovided number(s): ${unprovided.join(', ')}. Rewrite the 3 sentences removing every unprovided number so ONLY numbers from [${allowedNumbers.join(', ')}] appear.`;
          summary = await requestSummary(retryPrompt);
          unprovided = findUnprovidedNumbers(summary, allowedNumbers);
        }

        if (unprovided.length > 0) {
          throw new GeminiFailoverExhaustedError({
            errorCode: 'GROUNDING_ERROR',
            message: `Summary failed grounding check due to unprovided numbers: ${unprovided.join(', ')}`,
            httpStatus: 502,
            retryAfterSeconds: null,
            usedModel,
            fallbackUsed,
            modelsTried: [usedModel],
          });
        }

        const resultPayload = {
          summary,
          used_model: usedModel,
          fallback_used: fallbackUsed,
          cached: false,
        };
        summaryCache.set(cacheKey, resultPayload);
        return resultPayload;
      });

      const result = await promise;
      res.json({
        ...result,
        daily_calls_used: dailyCapTracker.getUsedCalls(),
        daily_calls_cap: SERVER_GEMINI_CONFIG.globalDailyAiCallCap,
      });
    } catch (err) {
      logRouteFailure('/api/dashboard-summary', err);
      sendJsonErrorFromCaught(res, err, dailyCapTracker);
    }
  });

  // Catch-all for unmatched /api routes before static/Vite SPA fallbacks
  app.use('/api', (_req, res) => {
    res.status(404).json(
      buildApiErrorPayload({
        errorCode: 'NOT_FOUND',
        message: 'API endpoint not found.',
      })
    );
  });

  const jsonErrorHandler: express.ErrorRequestHandler = (err, _req, res, _next) => {
    console.error('Unhandled server error:', err);
    if (res.headersSent) {
      return;
    }
    const errObj = err as { type?: string; status?: number; statusCode?: number };
    const isTooLarge = errObj?.type === 'entity.too.large' || errObj?.status === 413;
    const isBadJson = err instanceof SyntaxError || errObj?.type === 'entity.parse.failed';
    const status = isTooLarge
      ? 413
      : isBadJson
        ? 400
        : typeof errObj?.statusCode === 'number' && errObj.statusCode >= 400
          ? errObj.statusCode
          : typeof errObj?.status === 'number' && errObj.status >= 400
            ? errObj.status
            : 500;
    const classified = classifyGeminiError(err);
    const errorCode = isTooLarge
      ? 'PAYLOAD_TOO_LARGE'
      : isBadJson
        ? 'INVALID_JSON'
        : classified.code;
    const message = isTooLarge
      ? 'Request payload is too large (max 15MB).'
      : isBadJson
        ? 'Invalid JSON request body.'
        : classified.message;

    res.status(status).json(
      buildApiErrorPayload({
        errorCode,
        message,
        retryAfterSeconds: classified.retryAfterSeconds,
        usedModel: null,
        fallbackUsed: false,
      })
    );
  };

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use((req, res, next) => {
      if (req.path === '/api' || req.path.startsWith('/api/')) {
        res.status(404).json(
          buildApiErrorPayload({
            errorCode: 'NOT_FOUND',
            message: 'API endpoint not found.',
          })
        );
        return;
      }
      vite.middlewares(req, res, next);
    });
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      if (req.path === '/api' || req.path.startsWith('/api/')) {
        res.status(404).json(
          buildApiErrorPayload({
            errorCode: 'NOT_FOUND',
            message: 'API endpoint not found.',
          })
        );
        return;
      }
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.use(jsonErrorHandler);

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Munshi server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
