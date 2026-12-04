const AUDIO_MIME_CANDIDATES = [
  'audio/webm',
  'audio/mp4',
  'audio/webm;codecs=opus',
  'audio/mp4;codecs=mp4a.40.2',
] as const;

export interface AiUsageStats {
  used: number;
  cap: number;
}

export class ApiError extends Error {
  status: number;
  code?: string;
  retryAfterSeconds: number | null;
  usedModel: string | null;
  fallbackUsed: boolean;
  dailyCallsUsed: number | null;
  dailyCallsCap: number | null;

  constructor(
    message: string,
    status: number,
    options?: {
      code?: string;
      retryAfterSeconds?: number | null;
      usedModel?: string | null;
      fallbackUsed?: boolean;
      dailyCallsUsed?: number | null;
      dailyCallsCap?: number | null;
    }
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = options?.code;
    this.retryAfterSeconds = options?.retryAfterSeconds ?? null;
    this.usedModel = options?.usedModel ?? null;
    this.fallbackUsed = Boolean(options?.fallbackUsed);
    this.dailyCallsUsed = options?.dailyCallsUsed ?? null;
    this.dailyCallsCap = options?.dailyCallsCap ?? null;
  }
}

export function extractAiUsageFromPayload(data: unknown): AiUsageStats | null {
  if (!data || typeof data !== 'object') return null;
  const obj = data as { daily_calls_used?: unknown; daily_calls_cap?: unknown };
  if (
    typeof obj.daily_calls_used === 'number' &&
    Number.isFinite(obj.daily_calls_used) &&
    typeof obj.daily_calls_cap === 'number' &&
    Number.isFinite(obj.daily_calls_cap)
  ) {
    return { used: obj.daily_calls_used, cap: obj.daily_calls_cap };
  }
  return null;
}

export function selectSupportedAudioMimeType(
  isTypeSupported?: (mimeType: string) => boolean
): string {
  const checker =
    isTypeSupported ??
    (typeof MediaRecorder !== 'undefined' && typeof MediaRecorder.isTypeSupported === 'function'
      ? (mime: string) => MediaRecorder.isTypeSupported(mime)
      : null);

  if (!checker) {
    return '';
  }

  for (const candidate of AUDIO_MIME_CANDIDATES) {
    try {
      if (checker(candidate)) {
        return candidate;
      }
    } catch {
      // Ignore browser quirks for unsupported candidate strings
    }
  }

  return '';
}

export async function parseApiJsonResponse<T>(
  response: Response,
  fallbackMessage = 'Request failed'
): Promise<T> {
  const contentType = (response.headers.get('content-type') ?? '').toLowerCase();
  const isJson = contentType.includes('application/json') || contentType.includes('+json');

  if (!isJson) {
    throw new ApiError(
      `${fallbackMessage} (HTTP ${response.status}, unexpected non-JSON response).`,
      response.status,
      { code: 'NON_JSON_RESPONSE' }
    );
  }

  if (!response.ok) {
    let serverMessage = '';
    let serverCode: string | undefined;
    let retryAfterSeconds: number | null = null;
    let usedModel: string | null = null;
    let fallbackUsed = false;
    let dailyCallsUsed: number | null = null;
    let dailyCallsCap: number | null = null;

    try {
      const rawText = await response.text();
      if (rawText.trim()) {
        const parsed = JSON.parse(rawText) as {
          message?: unknown;
          error?: unknown;
          error_code?: unknown;
          code?: unknown;
          retry_after_seconds?: unknown;
          used_model?: unknown;
          fallback_used?: unknown;
          daily_calls_used?: unknown;
          daily_calls_cap?: unknown;
        };
        if (typeof parsed?.message === 'string' && parsed.message.trim()) {
          serverMessage = parsed.message.trim();
        } else if (typeof parsed?.error === 'string' && parsed.error.trim()) {
          serverMessage = parsed.error.trim();
        }
        if (typeof parsed?.error_code === 'string' && parsed.error_code.trim()) {
          serverCode = parsed.error_code.trim();
        } else if (typeof parsed?.code === 'string' && parsed.code.trim()) {
          serverCode = parsed.code.trim();
        }
        if (typeof parsed?.retry_after_seconds === 'number' && Number.isFinite(parsed.retry_after_seconds)) {
          retryAfterSeconds = Math.max(0, Math.ceil(parsed.retry_after_seconds));
        }
        if (typeof parsed?.used_model === 'string' && parsed.used_model.trim()) {
          usedModel = parsed.used_model.trim();
        }
        if (typeof parsed?.fallback_used === 'boolean') {
          fallbackUsed = parsed.fallback_used;
        }
        if (typeof parsed?.daily_calls_used === 'number' && Number.isFinite(parsed.daily_calls_used)) {
          dailyCallsUsed = parsed.daily_calls_used;
        }
        if (typeof parsed?.daily_calls_cap === 'number' && Number.isFinite(parsed.daily_calls_cap)) {
          dailyCallsCap = parsed.daily_calls_cap;
        }
      }
    } catch {
      // Fall back to HTTP status error below if error JSON cannot be parsed
    }

    const msg = serverMessage
      ? `${serverMessage} (HTTP ${response.status})`
      : `${fallbackMessage} (HTTP ${response.status}).`;

    throw new ApiError(msg, response.status, {
      code: serverCode,
      retryAfterSeconds,
      usedModel,
      fallbackUsed,
      dailyCallsUsed,
      dailyCallsCap,
    });
  }

  try {
    return (await response.json()) as T;
  } catch {
    throw new ApiError(
      `${fallbackMessage} (HTTP ${response.status}, invalid JSON response).`,
      response.status,
      { code: 'INVALID_JSON' }
    );
  }
}
