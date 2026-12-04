import test from 'node:test';
import assert from 'node:assert/strict';
import { ApiError, parseApiJsonResponse, selectSupportedAudioMimeType } from './apiClient';

test('selectSupportedAudioMimeType prefers audio/webm then audio/mp4 and codec variants', () => {
  assert.equal(
    selectSupportedAudioMimeType((m) => m === 'audio/webm' || m === 'audio/webm;codecs=opus'),
    'audio/webm'
  );
  assert.equal(
    selectSupportedAudioMimeType((m) => m === 'audio/mp4'),
    'audio/mp4'
  );
  assert.equal(
    selectSupportedAudioMimeType((m) => m === 'audio/webm;codecs=opus'),
    'audio/webm;codecs=opus'
  );
  assert.equal(
    selectSupportedAudioMimeType(() => false),
    ''
  );
});

test('parseApiJsonResponse returns parsed payload on ok JSON response', async () => {
  const res = new Response(JSON.stringify({ intent: 'credit', amount_pkr: 1500 }), {
    status: 200,
    headers: { 'content-type': 'application/json; charset=utf-8' },
  });
  const data = await parseApiJsonResponse<{ intent: string; amount_pkr: number }>(res);
  assert.equal(data.intent, 'credit');
  assert.equal(data.amount_pkr, 1500);
});

test('parseApiJsonResponse throws readable HTTP status error on HTML response instead of SyntaxError', async () => {
  const htmlRes = new Response('<!doctype html><html><body>Error</body></html>', {
    status: 500,
    headers: { 'content-type': 'text/html; charset=utf-8' },
  });
  await assert.rejects(
    () => parseApiJsonResponse(htmlRes, 'Could not parse entry automatically'),
    (err: unknown) => {
      assert.ok(err instanceof ApiError);
      assert.equal(err.status, 500);
      assert.equal(err.code, 'NON_JSON_RESPONSE');
      assert.match(err.message, /HTTP 500/);
      assert.doesNotMatch(err.message, /Unexpected token/);
      return true;
    }
  );
});

test('parseApiJsonResponse extracts unified error_code, message, retry_after_seconds, used_model, and fallback_used', async () => {
  const errRes = new Response(
    JSON.stringify({
      error_code: 'QUOTA_EXCEEDED',
      message: 'Quota exceeded for metric.',
      retry_after_seconds: 18,
      used_model: 'gemini-4-neon',
      fallback_used: true,
    }),
    {
      status: 429,
      headers: { 'content-type': 'application/json' },
    }
  );
  await assert.rejects(
    () => parseApiJsonResponse(errRes, 'Could not parse entry automatically'),
    (err: unknown) => {
      assert.ok(err instanceof ApiError);
      assert.equal(err.status, 429);
      assert.equal(err.code, 'QUOTA_EXCEEDED');
      assert.equal(err.retryAfterSeconds, 18);
      assert.equal(err.usedModel, 'gemini-4-neon');
      assert.equal(err.fallbackUsed, true);
      assert.match(err.message, /Quota exceeded for metric\. \(HTTP 429\)/);
      return true;
    }
  );
});
