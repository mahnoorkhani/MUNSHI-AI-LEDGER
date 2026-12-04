import test from 'node:test';
import assert from 'node:assert/strict';
import { classifyGeminiError, isRetryable429Or503 } from './geminiErrors';

test('classifyGeminiError extracts real Gemini error codes, HTTP statuses, and retryDelay seconds', () => {
  const perm = classifyGeminiError(
    new Error(JSON.stringify({ error: { code: 403, message: 'Caller lacks permission.', status: 'PERMISSION_DENIED' } }))
  );
  assert.equal(perm.code, 'PERMISSION_DENIED');
  assert.equal(perm.httpStatus, 403);
  assert.equal(perm.message, 'Caller lacks permission.');
  assert.equal(perm.retryable, false);
  assert.equal(perm.shouldFailover, false);

  const invalidKey = classifyGeminiError(
    new Error('API key not valid. Please pass a valid API key. (API_KEY_INVALID)')
  );
  assert.equal(invalidKey.code, 'API_KEY_INVALID');
  assert.equal(invalidKey.httpStatus, 400);
  assert.equal(invalidKey.shouldFailover, false);

  const quota = classifyGeminiError(
    new Error(
      JSON.stringify({
        error: {
          code: 429,
          message: 'Quota exceeded for metric.',
          status: 'RESOURCE_EXHAUSTED',
          details: [{ '@type': 'type.googleapis.com/google.rpc.RetryInfo', retryDelay: '18s' }],
        },
      })
    )
  );
  assert.equal(quota.code, 'QUOTA_EXCEEDED');
  assert.equal(quota.httpStatus, 429);
  assert.equal(quota.retryable, true);
  assert.equal(quota.shouldFailover, true);
  assert.equal(quota.retryAfterSeconds, 18);

  const textRetry = classifyGeminiError(
    new Error('429 Too Many Requests: Please retry in 11.4s')
  );
  assert.equal(textRetry.retryAfterSeconds, 12);

  const compoundRetry = classifyGeminiError(
    new Error('429 RESOURCE_EXHAUSTED: Quota exceeded. Please retry in 15h32m1.628586098s.')
  );
  assert.equal(compoundRetry.code, 'QUOTA_EXCEEDED');
  assert.equal(compoundRetry.retryAfterSeconds, 15 * 3600 + 32 * 60 + 2);

  const notFound = classifyGeminiError(
    new Error(JSON.stringify({ error: { code: 404, message: 'models/bad-model is not found', status: 'NOT_FOUND' } }))
  );
  assert.equal(notFound.code, 'MODEL_NOT_FOUND');
  assert.equal(notFound.httpStatus, 404);
  assert.equal(notFound.shouldFailover, false);

  const timeout = classifyGeminiError(new Error('GEMINI_TIMEOUT after 45000ms'));
  assert.equal(timeout.code, 'TIMEOUT');
  assert.equal(timeout.httpStatus, 504);
  assert.equal(timeout.shouldFailover, true);
});

test('isRetryable429Or503 only returns true for 429 and 503 errors', () => {
  assert.equal(isRetryable429Or503(new Error('503 UNAVAILABLE: high demand')), true);
  assert.equal(isRetryable429Or503(new Error('429 RESOURCE_EXHAUSTED')), true);
  assert.equal(isRetryable429Or503(new Error('403 PERMISSION_DENIED')), false);
  assert.equal(isRetryable429Or503(new Error('GEMINI_TIMEOUT after 20000ms')), false);
});
