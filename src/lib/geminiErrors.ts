export interface ClassifiedGeminiError {
  code: string;
  httpStatus: number;
  message: string;
  retryable: boolean;
  shouldFailover: boolean;
  retryAfterSeconds: number | null;
}

function tryParseJson(raw: string): Record<string, unknown> | null {
  const trimmed = raw.trim();
  if (!trimmed.startsWith('{')) return null;
  try {
    const parsed = JSON.parse(trimmed);
    if (parsed && typeof parsed === 'object') {
      return parsed as Record<string, unknown>;
    }
  } catch {
    // Ignore non-JSON error text
  }
  return null;
}

function parseDurationSeconds(val: unknown): number | null {
  if (typeof val === 'number' && Number.isFinite(val) && val > 0) {
    return Math.ceil(val);
  }
  if (typeof val === 'string') {
    const match = val.trim().match(/^(\d+(?:\.\d+)?)\s*(ms|s|sec|seconds?)?$/i);
    if (match) {
      const num = Number(match[1]);
      if (Number.isFinite(num) && num > 0) {
        const unit = (match[2] ?? 's').toLowerCase();
        return unit === 'ms' ? Math.max(1, Math.ceil(num / 1000)) : Math.ceil(num);
      }
    }
  }
  return null;
}

function extractRetryDelayFromObject(obj: Record<string, unknown>): number | null {
  if ('retryDelay' in obj) {
    const parsed = parseDurationSeconds(obj.retryDelay);
    if (parsed !== null) return parsed;
  }
  if ('retry_after_seconds' in obj) {
    const parsed = parseDurationSeconds(obj.retry_after_seconds);
    if (parsed !== null) return parsed;
  }
  if (Array.isArray(obj.details)) {
    for (const detail of obj.details) {
      if (detail && typeof detail === 'object') {
        const d = detail as Record<string, unknown>;
        if ('retryDelay' in d) {
          const parsed = parseDurationSeconds(d.retryDelay);
          if (parsed !== null) return parsed;
        }
      }
    }
  }
  return null;
}

function extractRetryDelayFromMessage(message: string): number | null {
  // Match JSON field "retryDelay": "12s" or "retryDelay":"12.4s"
  const jsonDelay = message.match(/"retryDelay"\s*:\s*"(\d+(?:\.\d+)?)s"/i);
  if (jsonDelay) {
    const sec = Math.ceil(Number(jsonDelay[1]));
    if (Number.isFinite(sec) && sec > 0) return sec;
  }
  // Match compound durations like "Please retry in 15h32m1.628586098s"
  const compound = message.match(
    /retry\s+(?:in|after)\s+(?:(\d+)h)?\s*(?:(\d+)m)?\s*(\d+(?:\.\d+)?)s\b/i
  );
  if (compound && (compound[1] || compound[2])) {
    const hours = Number(compound[1] ?? 0);
    const mins = Number(compound[2] ?? 0);
    const secs = Number(compound[3] ?? 0);
    const total = Math.ceil(hours * 3600 + mins * 60 + secs);
    if (Number.isFinite(total) && total > 0) return total;
  }
  // Match natural text like "Please retry in 14.23s" or "retry after 30 seconds"
  const textDelay = message.match(/retry\s+(?:in|after)\s+(\d+(?:\.\d+)?)\s*(s|sec|seconds?|ms)\b/i);
  if (textDelay) {
    const num = Number(textDelay[1]);
    if (Number.isFinite(num) && num > 0) {
      const unit = textDelay[2].toLowerCase();
      return unit === 'ms' ? Math.max(1, Math.ceil(num / 1000)) : Math.ceil(num);
    }
  }
  return null;
}

export function extractRawGeminiErrorDetails(err: unknown): {
  message: string;
  rawStatusText: string;
  numericStatus?: number;
  retryAfterSeconds: number | null;
} {
  let message = err instanceof Error ? err.message : String(err ?? '');
  let rawStatusText = '';
  let numericStatus: number | undefined;
  let retryAfterSeconds: number | null = null;

  if (err && typeof err === 'object') {
    const obj = err as Record<string, unknown>;
    if (typeof obj.status === 'number') numericStatus = obj.status;
    if (typeof obj.statusCode === 'number') numericStatus = obj.statusCode;
    if (typeof obj.status === 'string') rawStatusText = obj.status;
    if (typeof obj.code === 'string') rawStatusText = rawStatusText || obj.code;
    retryAfterSeconds = extractRetryDelayFromObject(obj);

    const nestedErr = obj.error;
    if (nestedErr && typeof nestedErr === 'object') {
      const n = nestedErr as Record<string, unknown>;
      if (typeof n.message === 'string' && n.message.trim()) message = n.message.trim();
      if (typeof n.status === 'string') rawStatusText = n.status;
      if (typeof n.code === 'number') numericStatus = n.code;
      retryAfterSeconds = retryAfterSeconds ?? extractRetryDelayFromObject(n);
    }
  }

  const parsed = tryParseJson(message);
  if (parsed) {
    const inner = (parsed.error && typeof parsed.error === 'object'
      ? parsed.error
      : parsed) as Record<string, unknown>;
    if (typeof inner.message === 'string' && inner.message.trim()) {
      message = inner.message.trim();
    }
    if (typeof inner.status === 'string' && inner.status.trim()) {
      rawStatusText = inner.status.trim();
    }
    if (typeof inner.code === 'number') {
      numericStatus = inner.code;
    }
    retryAfterSeconds = retryAfterSeconds ?? extractRetryDelayFromObject(inner);
  }

  // Handle wrapped SDK strings like "[403 PERMISSION_DENIED] ..." or JSON embedded after text
  const jsonStart = message.indexOf('{');
  if (jsonStart > 0) {
    const embedded = tryParseJson(message.slice(jsonStart));
    if (embedded) {
      const inner = (embedded.error && typeof embedded.error === 'object'
        ? embedded.error
        : embedded) as Record<string, unknown>;
      retryAfterSeconds = retryAfterSeconds ?? extractRetryDelayFromObject(inner);
      if (typeof inner.message === 'string' && inner.message.trim()) {
        message = inner.message.trim();
      }
      if (typeof inner.status === 'string' && inner.status.trim()) {
        rawStatusText = inner.status.trim();
      }
      if (typeof inner.code === 'number') {
        numericStatus = inner.code;
      }
    }
  }

  if (retryAfterSeconds === null) {
    retryAfterSeconds = extractRetryDelayFromMessage(message);
  }

  return {
    message: message.trim() || 'Unknown Gemini API error.',
    rawStatusText: rawStatusText.trim(),
    numericStatus,
    retryAfterSeconds,
  };
}

export function classifyGeminiError(err: unknown): ClassifiedGeminiError {
  const { message, rawStatusText, numericStatus, retryAfterSeconds } =
    extractRawGeminiErrorDetails(err);
  const combined = `${rawStatusText} ${message}`.toUpperCase();

  if (combined.includes('GEMINI_API_KEY IS NOT CONFIGURED')) {
    return {
      code: 'MISSING_API_KEY',
      httpStatus: 500,
      message,
      retryable: false,
      shouldFailover: false,
      retryAfterSeconds: null,
    };
  }

  if (
    combined.includes('GEMINI_TIMEOUT') ||
    combined.includes('PRIMARY_TIMEOUT') ||
    combined.includes('DEADLINE_EXCEEDED') ||
    combined.includes('TIMED OUT') ||
    (err instanceof Error && err.name === 'AbortError')
  ) {
    return {
      code: 'TIMEOUT',
      httpStatus: 504,
      message,
      retryable: false,
      shouldFailover: true,
      retryAfterSeconds: retryAfterSeconds ?? 5,
    };
  }

  if (
    combined.includes('API_KEY_INVALID') ||
    combined.includes('API KEY NOT VALID') ||
    combined.includes('INVALID API KEY')
  ) {
    return {
      code: 'API_KEY_INVALID',
      httpStatus: 400,
      message,
      retryable: false,
      shouldFailover: false,
      retryAfterSeconds: null,
    };
  }

  if (
    numericStatus === 403 ||
    combined.includes('PERMISSION_DENIED') ||
    combined.includes('DOES NOT HAVE PERMISSION')
  ) {
    return {
      code: 'PERMISSION_DENIED',
      httpStatus: 403,
      message,
      retryable: false,
      shouldFailover: false,
      retryAfterSeconds: null,
    };
  }

  if (
    combined.includes('QUOTA EXCEEDED') ||
    combined.includes('QUOTA_EXCEEDED') ||
    combined.includes('RESOURCE_EXHAUSTED') ||
    numericStatus === 429 ||
    combined.includes('TOO MANY REQUESTS')
  ) {
    return {
      code:
        combined.includes('QUOTA') || combined.includes('RESOURCE_EXHAUSTED')
          ? 'QUOTA_EXCEEDED'
          : 'RATE_LIMITED',
      httpStatus: 429,
      message,
      retryable: true,
      shouldFailover: true,
      retryAfterSeconds: retryAfterSeconds ?? 15,
    };
  }

  if (
    numericStatus === 404 ||
    combined.includes('MODEL_NOT_FOUND') ||
    combined.includes('NOT_FOUND') ||
    combined.includes('IS NOT FOUND') ||
    combined.includes('NOT SUPPORTED FOR GENERATECONTENT')
  ) {
    return {
      code: 'MODEL_NOT_FOUND',
      httpStatus: 404,
      message,
      retryable: false,
      shouldFailover: false,
      retryAfterSeconds: null,
    };
  }

  if (
    numericStatus === 503 ||
    combined.includes('SERVICE_UNAVAILABLE') ||
    combined.includes('UNAVAILABLE') ||
    combined.includes('HIGH DEMAND') ||
    combined.includes('OVERLOADED')
  ) {
    return {
      code: 'SERVICE_UNAVAILABLE',
      httpStatus: 503,
      message,
      retryable: true,
      shouldFailover: true,
      retryAfterSeconds: retryAfterSeconds ?? 5,
    };
  }

  if (numericStatus === 400 || combined.includes('INVALID_ARGUMENT')) {
    return {
      code: 'INVALID_ARGUMENT',
      httpStatus: 400,
      message,
      retryable: false,
      shouldFailover: false,
      retryAfterSeconds: null,
    };
  }

  const fallbackCode =
    rawStatusText && /^[A-Z0-9_]+$/.test(rawStatusText.toUpperCase())
      ? rawStatusText.toUpperCase()
      : 'GEMINI_ERROR';

  return {
    code: fallbackCode,
    httpStatus:
      typeof numericStatus === 'number' && numericStatus >= 400 && numericStatus < 600
        ? numericStatus
        : 502,
    message,
    retryable: false,
    shouldFailover: false,
    retryAfterSeconds,
  };
}

export function isRetryable429Or503(err: unknown): boolean {
  const classified = classifyGeminiError(err);
  return classified.httpStatus === 429 || classified.httpStatus === 503;
}
