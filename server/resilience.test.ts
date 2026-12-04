import test from 'node:test';
import assert from 'node:assert/strict';
import { ThinkingLevel } from '@google/genai';
import {
  DailyCapTracker,
  GeminiFailoverExhaustedError,
  InFlightDeduplicator,
  ModelCooldownTracker,
  SlidingWindowRateLimiter,
  TtlCache,
  executeWithModelFailover,
  withTimeout,
} from './resilience';
import type { GeminiModelConfig } from './geminiConfig';

const TEST_MODELS: readonly GeminiModelConfig[] = [
  { id: 'model-flash-1', label: 'Primary', tier: 'flash-primary', thinkingLevel: ThinkingLevel.MINIMAL, temperature: 0.1 },
  { id: 'model-flash-2', label: 'Secondary', tier: 'flash-fallback', thinkingLevel: ThinkingLevel.LOW },
  { id: 'model-pro-3', label: 'Pro', tier: 'pro-fallback', thinkingLevel: ThinkingLevel.LOW },
];

const silentLogger = { warn: () => {}, error: () => {} };

test('executeWithModelFailover retries 503 up to 2 times with ~1s then ~3s backoff before failing over', async () => {
  const calls: string[] = [];
  const sleeps: number[] = [];

  const res = await executeWithModelFailover(
    async (m) => {
      calls.push(m.id);
      if (m.id === 'model-flash-1') {
        throw new Error(JSON.stringify({ error: { code: 503, message: 'High demand', status: 'UNAVAILABLE' } }));
      }
      return 'ok-from-second';
    },
    {
      timeoutMs: 5000,
      models: TEST_MODELS,
      retry503BaseMs: [1000, 3000],
      sleepFn: async (ms) => {
        sleeps.push(ms);
      },
      randomFn: () => 0.5, // exact 1.0x multiplier
      logger: silentLogger,
    }
  );

  assert.equal(res.result, 'ok-from-second');
  assert.equal(res.usedModel, 'model-flash-2');
  assert.equal(res.fallbackUsed, true);
  assert.deepEqual(calls, ['model-flash-1', 'model-flash-1', 'model-flash-1', 'model-flash-2']);
  assert.deepEqual(sleeps, [1000, 3000]);
});

test('executeWithModelFailover does not retry 429 on same model, honors retryDelay, and moves to next model', async () => {
  const calls: string[] = [];
  const sleeps: number[] = [];

  const res = await executeWithModelFailover(
    async (m) => {
      calls.push(m.id);
      if (m.id === 'model-flash-1') {
        throw new Error(
          JSON.stringify({
            error: {
              code: 429,
              message: 'Quota exceeded. Please retry in 2s.',
              status: 'RESOURCE_EXHAUSTED',
            },
          })
        );
      }
      if (m.id === 'model-flash-2') {
        throw new Error('GEMINI_TIMEOUT: timed out');
      }
      return 'ok-from-pro';
    },
    {
      timeoutMs: 5000,
      models: TEST_MODELS,
      maxInline429DelayWaitMs: 5000,
      sleepFn: async (ms) => {
        sleeps.push(ms);
      },
      logger: silentLogger,
    }
  );

  assert.equal(res.result, 'ok-from-pro');
  assert.equal(res.usedModel, 'model-pro-3');
  assert.equal(res.fallbackUsed, true);
  // Each model tried once (no same-model retry on 429 or TIMEOUT)
  assert.deepEqual(calls, ['model-flash-1', 'model-flash-2', 'model-pro-3']);
  assert.deepEqual(sleeps, [2000]);
});

test('executeWithModelFailover stops immediately without failing over on 403 PERMISSION_DENIED', async () => {
  const calls: string[] = [];
  await assert.rejects(
    () =>
      executeWithModelFailover(
        async (m) => {
          calls.push(m.id);
          throw new Error(
            JSON.stringify({ error: { code: 403, message: 'Forbidden', status: 'PERMISSION_DENIED' } })
          );
        },
        {
          timeoutMs: 5000,
          models: TEST_MODELS,
          sleepFn: async () => {},
          logger: silentLogger,
        }
      ),
    (err: unknown) => {
      assert.ok(err instanceof GeminiFailoverExhaustedError);
      assert.equal(err.errorCode, 'PERMISSION_DENIED');
      assert.equal(err.usedModel, 'model-flash-1');
      assert.equal(err.fallbackUsed, false);
      return true;
    }
  );
  assert.deepEqual(calls, ['model-flash-1']);
});

test('TtlCache expires entries after 10 minutes and InFlightDeduplicator coalesces identical calls', async () => {
  let fakeNow = 1_000_000;
  const cache = new TtlCache<string>(10 * 60 * 1000, () => fakeNow);
  cache.set('k1', 'cached-val');
  assert.equal(cache.get('k1'), 'cached-val');

  fakeNow += 9 * 60 * 1000;
  assert.equal(cache.get('k1'), 'cached-val');

  fakeNow += 61 * 1000;
  assert.equal(cache.get('k1'), null);

  const dedup = new InFlightDeduplicator();
  let runs = 0;
  let release!: (v: string) => void;
  const blocker = new Promise<string>((r) => {
    release = r;
  });

  const first = dedup.run('u1:text', async () => {
    runs += 1;
    return await blocker;
  });
  const second = dedup.run('u1:text', async () => {
    runs += 1;
    return 'should-not-run';
  });

  assert.equal(first.deduplicated, false);
  assert.equal(second.deduplicated, true);
  release('shared-result');
  const [a, b] = await Promise.all([first.promise, second.promise]);
  assert.equal(a, 'shared-result');
  assert.equal(b, 'shared-result');
  assert.equal(runs, 1);
});

test('SlidingWindowRateLimiter enforces 30/min per user and DailyCapTracker enforces daily cap', () => {
  let fakeNow = Date.UTC(2026, 11, 3, 12, 0, 0);
  const limiter = new SlidingWindowRateLimiter(30, 60_000, () => fakeNow);

  for (let i = 0; i < 30; i++) {
    assert.equal(limiter.consume('userA').allowed, true);
  }
  const blocked = limiter.consume('userA');
  assert.equal(blocked.allowed, false);
  assert.ok(blocked.retryAfterSeconds >= 1);
  // Different user has own limit
  assert.equal(limiter.consume('userB').allowed, true);

  // Advance 61s -> window resets
  fakeNow += 61_000;
  assert.equal(limiter.consume('userA').allowed, true);

  const cap = new DailyCapTracker(2, () => fakeNow);
  assert.equal(cap.tryConsume().allowed, true);
  assert.equal(cap.tryConsume().allowed, true);
  const capped = cap.tryConsume();
  assert.equal(capped.allowed, false);
  assert.ok(capped.retryAfterSeconds > 0);
});

test('executeWithModelFailover preserves transient 503 retryability when Pro fallback has Free Tier limit: 0', async () => {
  await assert.rejects(
    () =>
      executeWithModelFailover(
        async (m) => {
          if (m.id !== 'model-pro-3') {
            throw new Error(
              JSON.stringify({ error: { code: 503, message: 'High demand', status: 'UNAVAILABLE' } })
            );
          }
          throw new Error(
            JSON.stringify({
              error: {
                code: 429,
                message:
                  'Quota exceeded for metric: limit: 0, model: model-pro-3, description: Free Tier. Please retry in 16h.',
                status: 'RESOURCE_EXHAUSTED',
                details: [{ retryDelay: '57600s' }],
              },
            })
          );
        },
        {
          timeoutMs: 5000,
          models: TEST_MODELS,
          retry503BaseMs: [],
          sleepFn: async () => {},
          logger: silentLogger,
        }
      ),
    (err: unknown) => {
      assert.ok(err instanceof GeminiFailoverExhaustedError);
      assert.equal(err.errorCode, 'SERVICE_UNAVAILABLE');
      assert.equal(err.httpStatus, 503);
      assert.equal(err.retryAfterSeconds, 5);
      return true;
    }
  );
});

test('ModelCooldownTracker skips quota-exhausted models until cooldown expires or API key fingerprint changes', async () => {
  let fakeNow = 1_000_000;
  const tracker = new ModelCooldownTracker(() => fakeNow);
  const calls: string[] = [];

  // First call hits 429 on primary, succeeds on secondary
  await executeWithModelFailover(
    async (m) => {
      calls.push(m.id);
      if (m.id === 'model-flash-1') {
        throw new Error(
          JSON.stringify({
            error: {
              code: 429,
              message: 'Quota exceeded. Please retry in 300s.',
              status: 'RESOURCE_EXHAUSTED',
            },
          })
        );
      }
      return 'ok-2';
    },
    {
      timeoutMs: 5000,
      models: TEST_MODELS.slice(0, 2),
      cooldownTracker: tracker,
      apiKeyFingerprint: 'key-1',
      sleepFn: async () => {},
      logger: silentLogger,
    }
  );
  assert.deepEqual(calls, ['model-flash-1', 'model-flash-2']);

  // Second call skips model-flash-1 cleanly without hitting it
  calls.length = 0;
  const secondRes = await executeWithModelFailover(
    async (m) => {
      calls.push(m.id);
      return 'ok-2-cached-skip';
    },
    {
      timeoutMs: 5000,
      models: TEST_MODELS.slice(0, 2),
      cooldownTracker: tracker,
      apiKeyFingerprint: 'key-1',
      sleepFn: async () => {},
      logger: silentLogger,
    }
  );
  assert.equal(secondRes.usedModel, 'model-flash-2');
  assert.deepEqual(calls, ['model-flash-2']);

  // Changing API key fingerprint tries model-flash-1 again immediately
  calls.length = 0;
  const newKeyRes = await executeWithModelFailover(
    async (m) => {
      calls.push(m.id);
      return 'ok-new-key';
    },
    {
      timeoutMs: 5000,
      models: TEST_MODELS.slice(0, 2),
      cooldownTracker: tracker,
      apiKeyFingerprint: 'key-2',
      sleepFn: async () => {},
      logger: silentLogger,
    }
  );
  assert.equal(newKeyRes.usedModel, 'model-flash-1');
  assert.deepEqual(calls, ['model-flash-1']);
});

test('withTimeout aborts AbortSignal immediately when timeout elapses', async () => {
  let aborted = false;
  await assert.rejects(
    () =>
      withTimeout(
        (signal) =>
          new Promise<string>((_resolve) => {
            signal.addEventListener('abort', () => {
              aborted = true;
            });
          }),
        30,
        'abort-check'
      ),
    /GEMINI_TIMEOUT/
  );
  assert.equal(aborted, true);
});
